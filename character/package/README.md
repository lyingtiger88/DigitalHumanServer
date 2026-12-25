# Digital Human Character Package (DHC)

This is the project-owned interchange contract for base characters. It is deliberately independent of Humanoit's MetaHuman DNA package format.

## Layout

A package is a versioned directory. A future archive format may wrap this directory, but the runtime contract stays the same.

```text
<character-id>.dhc/
├── manifest.json
├── mesh/
│   ├── positions.f32
│   ├── indices.u32
│   ├── normals.f32
│   ├── uv0.f32
│   ├── skin-joints.u16
│   └── skin-weights.f32
├── morphs/
│   ├── body/
│   └── face/
├── rig/
│   ├── skeleton.json
│   └── facial-controls.json
├── regions/
│   ├── body.json
│   ├── face.json
│   └── scalp.json
└── materials/
    └── slots.json
```

All binary arrays are little-endian. Vertex and index ordering is immutable within a package version. Morph targets refer to the same vertex index space as the base mesh. Any topology change requires a new package version and regenerated dependent maps.

## Manifest

See `manifest.schema.json`. Every referenced file has an exact byte size and SHA-256 digest. The server verifies the manifest and files before making a package available to a worker.

## Required invariants

- One base mesh has a stable vertex count and index count.
- Triangle indices are in range and the mesh has no non-finite coordinates.
- UV and normal arrays match the base vertex count.
- Skin joints reference declared skeleton joints.
- Skin weights are finite, non-negative and normalized per vertex.
- Morph deltas match the base vertex count and use explicit min/max/default values.
- Body/face region maps reference valid vertex indices.
- Facial controls map to named morph targets or rig channels.
- The scalp map defines valid attachment points and guide coordinate frames.
- All material slots and texture channels are declared; missing textures never silently fall back to third-party assets.

The first package will be authored by this project. No Humanoit, MetaHuman, Epic, SAFE-Hair or other third-party character data is assumed.
