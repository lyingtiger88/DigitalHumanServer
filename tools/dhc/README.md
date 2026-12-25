# DHC Authoring Pipeline

This directory contains the project-owned bridge from a rigged Blender humanoid
to the Digital Human Character (DHC) v1 package. Blender and MPFB2 remain
external authoring dependencies; their code is not copied into this repository.

## Initial character authoring frontend

Use Blender 4.2 or newer with MPFB2. MPFB2 supports parametric human creation,
body and face editing, rigging, and shape keys. Its source is GPL-3.0-or-later,
while the core character assets are CC0-1.0. Keep MPFB2 external and record the
exact release and asset-pack licenses used for each published character.
Do not assume every optional third-party asset pack has the same license.

Official references:
- MPFB: https://github.com/makehumancommunity/mpfb2
- MPFB documentation: https://static.makehumancommunity.org/mpfb/docs/getting_started.html
- MPFB license split: https://github.com/makehumancommunity/mpfb2/blob/master/LICENSE.md

## Blender scene requirements

1. Generate a humanoid in MPFB2.
2. Select and activate the intended body mesh.
3. Bind it to an armature with an Armature modifier or armature parent.
4. Ensure an active UV map exists.
5. Ensure every exported mesh vertex has weights assigned to armature bone groups.
6. Weighted vertex-group names must exactly match armature bone names.
7. Optional shape keys become body or face morph targets. Names containing
   face, head, eye, brow, jaw, mouth, nose, or lip are classified as face morphs.

The exporter triangulates the mesh and splits exported vertices at UV/normal
seams. It copies source positions, weights, and shape-key deltas to each split
vertex. It exports the active UV layer and loop normals.

## Export

From the repository root, run Blender with the saved character scene:

```bash
blender --background character.blend \
  --python tools/dhc/blender_export_dhc.py -- \
  --id base-human-v1 \
  --name "Base Human" \
  --output ./base-human-v1.dhc \
  --influences 4
```

The output directory must not already exist. Existing packages are never
overwritten by the exporter.

## Validate

On a workstation with Node.js:

```bash
npm run validate-character --prefix server -- /absolute/path/to/base-human-v1.dhc
```

On the server, Node.js runs inside Docker. Copy the completed package into
character/library on the host, then run:

```bash
sudo docker compose --env-file .env -f deploy/compose.yaml run --rm --no-deps api \
  node /app/src/validate-character.mjs /characters/base-human-v1.dhc
```

The character/library directory is mounted read-only in API and worker
containers. Copy packages into it on the host, not through /characters.

## Initial exporter scope and limitations

- One active mesh and one armature per package.
- One active UV layer.
- Every weighted vertex group must map to an armature bone.
- Materials, textures, clothing, separate teeth/eye meshes, and corrective
  drivers are not exported yet.
- Coordinates are exported in Blender object-local space. The consuming
  engine adapter must define and apply coordinate-system conversion.
- The exporter must pass Blender-based integration tests before production use.
- This exporter packages an authored character; it does not itself synthesize
  a human mesh. MPFB2 is the first authoring frontend and can later be replaced
  by a project-native generator without changing the DHC package contract.
