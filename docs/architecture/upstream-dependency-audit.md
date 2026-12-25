# Humanoit upstream dependency audit

## Finding

Humanoit is not a self-contained, base-mesh-agnostic digital-human engine. Its editor code is open source, but the current character pipeline is built around a publisher-pinned MetaHuman/Unreal Engine data profile.

Evidence in upstream source:
- `services/character-catalog.mjs` identifies Epic Games as publisher, pins the character package to Unreal Engine 5.9 and defines generated character packs.
- `services/epic-data.mjs` loads verified tables from the Epic data root and generated package store.
- `services/character-body/dna.mjs` validates a fixed-size DNA payload against a pinned SHA-256 and explicitly requires the verified UE 5.9 `body_model.dna`.
- `services/character-dna/recipe.json` lists MetaHuman Character and MetaHuman Core Tech DNA inputs.
- `docs/packages.md` requires a private preview directory containing CharacterRuntime, Materials and Library data. The browser preview downloads a character data pack on first use.
- `docs/browser-and-mcp.md` describes a browser tab paired with Companion. MCP commands are forwarded to that authenticated tab; MCP is not a standalone headless generation API.

## Consequence for DigitalHumanServer

A project-owned base mesh cannot simply be dropped into Humanoit and expected to work. The current body, face, rig, fitting and material pipeline expects the pinned data profile, topology and vertex ordering. Replacing the default thumbnails or supplying a different mesh is insufficient.

The current server API is therefore an orchestration scaffold only. It must not claim character generation until a project-owned character package can pass the engine contract without Epic character data.

## Data and license boundary

- Humanoit's original code and documentation are MIT-licensed.
- `LICENSES.md` explicitly excludes most models, data, artwork and media from that grant and lists separate publisher terms.
- SAFE-Hair's model/reference-data combination is limited to internal noncommercial research. It is not part of this service plan.
- The optional NeDO cloth-baking integration is GPL-3.0-or-later. Do not include it in a commercial deployment without a separate license decision.
- The mirror removes upstream artwork and character-adjacent media excluded from the MIT grant or requiring separate rights review. The Apache-2.0 hair solver and its notices are retained.

## Engineering decision

Keep Humanoit as a replaceable reference/adapter, not as the authoritative character data model.

Build a project-owned character package with:
1. neutral base mesh and stable topology;
2. region and landmark maps;
3. body and facial morph targets;
4. skeleton, bind pose and skin weights;
5. facial control definitions and expression shapes;
6. material slots and texture channel definitions;
7. hair attachment/scalp guides;
8. garment fitting surfaces and body collision proxies;
9. package version, checksums and provenance.

Then run a compatibility spike against Humanoit's body/face/hair/clothing modules. Reuse only modules that accept the project-owned data without loading Epic packages. Rewrite or replace tightly coupled modules instead of carrying the Epic dependency into production.

## Server execution gate

The first production gate remains unattended open/edit/save/reopen on Linux. Browser + Companion + MCP require an approved browser session; the upstream docs describe one-time pairing and remembered connections. This is not equivalent to a headless engine API. Any browser automation must run in an isolated worker, use a pre-approved origin, keep Companion bound to loopback, and avoid replaying edits after a timeout.
