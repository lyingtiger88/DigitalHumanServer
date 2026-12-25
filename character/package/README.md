# Digital Human Character Package (DHC)

DHC is the project-owned base-character format. It is independent of Humanoit's MetaHuman DNA package format.

## Directory layout

```text
<id>.dhc/
├── manifest.json
├── mesh/
│   ├── positions.f32
│   ├── indices.u32
│   ├── normals.f32
│   ├── uv0.f32
│   ├── skin-joints.u16
│   └── skin-weights.f32
├── morphs/body/
├── morphs/face/
└── rig/skeleton.json
```

All binary arrays are little-endian. Positions and normals contain three float32 values per vertex; UV0 contains two; indices are uint32; skin joints are uint16 and skin weights are float32, with 4 or 8 influences per vertex. Morph files contain three float32 deltas per vertex.

Vertex/index ordering is immutable within a package version. Morph targets use the same vertex index space. Any topology change requires a new package version and regenerated dependent maps. Skeleton joints are parent-first, have unique names, and store a 10-value bind pose (translation, quaternion, scale).

See `manifest.schema.json`. Every referenced file has an exact byte size and SHA-256 digest. `validateDhcPackage()` checks paths, sizes, hashes, indices, finite values, normalized skin weights and skeleton hierarchy.

## Required invariants

- Stable base topology and vertex ordering.
- No non-finite vertex, normal, UV, morph or weight values.
- Triangle indices stay inside the vertex range.
- Skin joints reference declared joints and weights sum to 1.
- Morph deltas match the base vertex count and declared range.
- No symlinks, path traversal, unlisted files or third-party fallback assets.

No Humanoit, MetaHuman, Epic, SAFE-Hair or other third-party character data is assumed. The first production base character must be authored by this project.
