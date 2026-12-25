# DigitalHumanServer

Server-side digital human creation platform built around a replaceable character-generation engine. Humanoit is evaluated as the first editor/engine adapter; it is not the product boundary.

## Current objective

Run the Humanoit codebase on a Linux server, prove unattended project creation and editing with a custom base character, then expose a stable job API. Character models, identity data and production assets will be authored and owned by this project. Do not depend on Humanoit's bundled character packs or third-party character libraries for the production pipeline.

## Repository layout

- `server/`: API, job queue and engine orchestration.
- `engine/humanoit-adapter/`: integration boundary for Humanoit.
- `character/`: project-owned base mesh and character systems.
- `deploy/`: container and server deployment.
- `docs/`: architecture, decisions and operational runbooks.
- `tests/`: automated tests.

## Upstream source

The upstream Humanoit source is mirrored into this repository's `main` branch by the bootstrap workflow. Its original license and third-party notices are retained. The mirror is a source starting point, not permission to redistribute excluded models, data, artwork or media. Review `LICENSES.md` before using any upstream asset or runtime package.

Upstream: https://github.com/azakhary/humanoit

## Development status

The first milestone is server feasibility, not a production claim:
1. Linux install and build.
2. Companion + browser automation.
3. Headless project open/edit/save proof.
4. Custom base-character compatibility.
5. API worker and deployment hardening.

No end-to-end character generation is considered available until automated tests prove it.
