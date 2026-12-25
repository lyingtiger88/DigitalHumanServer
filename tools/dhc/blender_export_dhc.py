#!/usr/bin/env python3
"""Export the active rigged Blender mesh as a Digital Human Character v1 package."""
import argparse
import hashlib
import json
import re
import struct
import sys
from pathlib import Path

import bpy


def arguments():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--id", required=True)
    parser.add_argument("--name", required=True)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--influences", type=int, choices=(4, 8), default=4)
    return parser.parse_args(argv)


def pack_floats(values):
    return struct.pack("<" + "f" * len(values), *values)


def pack_u16(values):
    return struct.pack("<" + "H" * len(values), *values)


def pack_u32(values):
    return struct.pack("<" + "I" * len(values), *values)


def write_file(root, name, data, records):
    path = root / name
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)
    records[name] = {"bytes": len(data), "sha256": hashlib.sha256(data).hexdigest()}


def ordered_bones(armature):
    result, seen = [], set()

    def visit(bone):
        if bone.name in seen:
            return
        if bone.parent:
            visit(bone.parent)
        seen.add(bone.name)
        result.append(bone)

    for bone in armature.data.bones:
        visit(bone)
    return result


def bind_pose(bone):
    matrix = bone.matrix_local.copy()
    if bone.parent:
        matrix = bone.parent.matrix_local.inverted() @ matrix
    translation, rotation, scale = matrix.decompose()
    return [
        translation.x, translation.y, translation.z,
        rotation.x, rotation.y, rotation.z, rotation.w,
        scale.x, scale.y, scale.z,
    ]


def main():
    args = arguments()
    if not re.fullmatch(r"[a-z0-9][a-z0-9._-]{1,63}", args.id):
        raise ValueError("Invalid DHC id.")
    if not args.name.strip() or len(args.name) > 120:
        raise ValueError("Name must contain 1-120 characters.")
    if args.output.exists():
        raise FileExistsError("Refusing to overwrite: " + str(args.output))

    obj = bpy.context.view_layer.objects.active
    if obj is None or obj.type != "MESH":
        raise RuntimeError("Select and activate the intended humanoid mesh.")
    modifiers = [m for m in obj.modifiers if m.type == "ARMATURE" and m.object]
    armature = modifiers[0].object if modifiers else (
        obj.parent if obj.parent and obj.parent.type == "ARMATURE" else None
    )
    if armature is None:
        raise RuntimeError("The mesh needs an Armature modifier or armature parent.")
    if not obj.data.uv_layers.active:
        raise RuntimeError("An active UV map is required.")

    mesh = obj.data
    mesh.calc_loop_triangles()
    bones = ordered_bones(armature)
    if not bones or len(bones) > 4096:
        raise RuntimeError("Armature must contain 1-4096 bones.")
    bone_ids = {bone.name: i for i, bone in enumerate(bones)}

    # Duplicate vertices where UVs or corner normals differ.
    uv_data = mesh.uv_layers.active.data
    vertices, triangles, cache = [], [], {}
    for tri in mesh.loop_triangles:
        tri_out = []
        for loop_index in tri.loops:
            loop = mesh.loops[loop_index]
            source = loop.vertex_index
            uv = uv_data[loop_index].uv
            normal = loop.normal
            key = (source, round(uv.x, 7), round(uv.y, 7),
                   round(normal.x, 7), round(normal.y, 7), round(normal.z, 7))
            out_index = cache.get(key)
            if out_index is None:
                out_index = len(vertices)
                cache[key] = out_index
                vertices.append((source, (float(uv.x), float(uv.y)),
                                 (float(normal.x), float(normal.y), float(normal.z))))
            tri_out.append(out_index)
        triangles.extend(tri_out)

    if len(vertices) < 3 or not triangles:
        raise RuntimeError("Mesh triangulation produced no geometry.")

    positions, normals, uvs = [], [], []
    joints, weights = [], []
    group_map = {
        group.index: bone_ids[group.name]
        for group in obj.vertex_groups if group.name in bone_ids
    }
    for source, uv, normal in vertices:
        vertex = mesh.vertices[source]
        positions.extend((float(vertex.co.x), float(vertex.co.y), float(vertex.co.z)))
        normals.extend(normal)
        uvs.extend(uv)

        influences = []
        for assignment in vertex.groups:
            if assignment.weight <= 0:
                continue
            if assignment.group not in group_map:
                group_name = obj.vertex_groups[assignment.group].name
                raise RuntimeError("Weighted vertex group does not match a bone: " + group_name)
            influences.append((group_map[assignment.group], float(assignment.weight)))
        influences.sort(key=lambda pair: pair[1], reverse=True)
        influences = influences[:args.influences]
        total = sum(weight for _, weight in influences)
        if total <= 1e-8:
            raise RuntimeError("A mesh vertex has no bone weights.")
        influences = [(joint, weight / total) for joint, weight in influences]
        while len(influences) < args.influences:
            influences.append((influences[0][0], 0.0))
        joints.extend(joint for joint, _ in influences)
        weights.extend(weight for _, weight in influences)

    output = args.output.resolve()
    output.mkdir(parents=True)
    records = {}
    write_file(output, "mesh/positions.f32", pack_floats(positions), records)
    write_file(output, "mesh/indices.u32", pack_u32(triangles), records)
    write_file(output, "mesh/normals.f32", pack_floats(normals), records)
    write_file(output, "mesh/uv0.f32", pack_floats(uvs), records)
    write_file(output, "mesh/skin-joints.u16", pack_u16(joints), records)
    write_file(output, "mesh/skin-weights.f32", pack_floats(weights), records)

    skeleton = {"joints": [{
        "name": bone.name,
        "parent": bone_ids[bone.parent.name] if bone.parent else -1,
        "bindPose": bind_pose(bone),
    } for bone in bones]}
    write_file(output, "rig/skeleton.json",
               json.dumps(skeleton, separators=(",", ":")).encode("utf-8"), records)

    morph_targets = []
    morph_ids = set()
    shape_keys = mesh.shape_keys
    if shape_keys:
        basis = shape_keys.reference_key
        for key in shape_keys.key_blocks:
            if key == basis:
                continue
            target_id = re.sub(r"[^a-z0-9_-]+", "_", key.name.lower()).strip("_-")
            if not re.fullmatch(r"[a-z0-9][a-z0-9_-]{1,63}", target_id):
                raise RuntimeError("Shape key name must normalize to a 2-64 character morph id: " + key.name)
            if target_id in morph_ids:
                raise RuntimeError("Shape key names collide after normalization: " + target_id)
            morph_ids.add(target_id)
            if len(morph_ids) > 256:
                raise RuntimeError("DHC supports at most 256 morph targets.")
            region = "face" if re.search(
                r"face|head|eye|brow|jaw|mouth|nose|lip", target_id
            ) else "body"
            relative_key = key.relative_key or basis
            deltas = []
            for source, _, _ in vertices:
                delta = key.data[source].co - relative_key.data[source].co
                deltas.extend((float(delta.x), float(delta.y), float(delta.z)))
            filename = "morphs/{}/{}.f32".format(region, target_id)
            write_file(output, filename, pack_floats(deltas), records)
            morph_targets.append({
                "id": target_id, "file": filename, "region": region,
                "min": float(key.slider_min), "max": float(key.slider_max),
                "default": float(key.value),
            })

    manifest = {
        "format": "DHC", "version": 1, "id": args.id, "name": args.name.strip(),
        "mesh": {
            "vertexCount": len(vertices), "indexCount": len(triangles),
            "positionFile": "mesh/positions.f32", "indexFile": "mesh/indices.u32",
            "normalFile": "mesh/normals.f32", "uv0File": "mesh/uv0.f32",
            "skinJointFile": "mesh/skin-joints.u16",
            "skinWeightFile": "mesh/skin-weights.f32",
            "skinInfluences": args.influences,
        },
        "skeleton": {"jointCount": len(bones), "file": "rig/skeleton.json"},
        "morphTargets": morph_targets, "files": records,
    }
    (output / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    print(json.dumps({
        "exported": True, "output": str(output), "vertices": len(vertices),
        "triangles": len(triangles) // 3, "joints": len(bones),
        "morphTargets": len(morph_targets), "files": len(records),
    }, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        print("DHC export failed: {}".format(error), file=sys.stderr)
        raise
