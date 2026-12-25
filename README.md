# DigitalHumanServer

Server-side digital human creation platform. Humanoit is the first source code candidate, not the product boundary. The project owns its base-character data format and generation pipeline.

## Current implementation

- Humanoit source mirror imported with upstream history preserved as a second parent.
- Upstream artwork and character-adjacent assets excluded when the MIT grant did not cover redistribution or rights were unclear.
- Authenticated job API with bounded JSON input and atomic file-backed job storage.
- Fail-closed worker: generation requests are marked blocked until the Linux Humanoit adapter and project-owned character package pass end-to-end tests.
- Docker deployment for API and worker.
- DHC v1 project-owned character package contract.
- CI validates the server API, Humanoit public tests, license inventory and web build.

**Not ready for real character generation yet.** Humanoit's current body/face pipeline is coupled to a pinned Epic/MetaHuman UE 5.9 data profile. A custom base mesh is not a drop-in replacement. See [the dependency audit](docs/architecture/upstream-dependency-audit.md).

## Run the API locally

Requirements: Node.js 22.12+.

```bash
cp .env.example .env
# Set DHS_API_TOKEN to a long random secret in .env
npm test --prefix server
node --env-file=.env server/src/index.mjs
```

The API listens on port 8787 by default. In production, set `NODE_ENV=production` and `DHS_API_TOKEN`. Requests use `Authorization: Bearer <token>`.

## Run with Docker

From the repository root:

```bash
bash deploy/install-linux.sh
curl http://127.0.0.1:8787/health
```

The API binds to loopback only. Put it behind an HTTPS reverse proxy before remote access. The worker currently fails closed and does not fabricate successful output. Put project-owned packages in `character/library/<id>.dhc/`; the API validates the package before accepting a job. No character package is bundled.

## Submit a test job

```bash
TOKEN="$(grep '^DHS_API_TOKEN=' .env | cut -d= -f2-)"
curl -sS -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"baseCharacterId":"studio-base","heightCm":178}' \
  http://127.0.0.1:8787/api/v1/jobs
```

The API returns a job ID. Until the engine adapter is validated, the worker changes the job state to `blocked` with `HUMANOIT_ADAPTER_NOT_READY`.

## Architecture and roadmap

- [Server MVP and API contract](docs/architecture/server-mvp.md)
- [Humanoit dependency and licensing audit](docs/architecture/upstream-dependency-audit.md)
- [Linux deployment](docs/deployment/linux.md)
- [Humanoit adapter boundary](engine/humanoit-adapter/README.md)
- [DHC project-owned base character package](character/package/README.md)
- Validate a package with `npm run validate-character --prefix server -- /absolute/path/to/base.dhc`
- [Upstream asset exclusions](docs/upstream/ASSET_EXCLUSIONS.md)

## Upstream

Source: https://github.com/azakhary/humanoit

Original MIT license, upstream LICENSES.md and third-party notices are retained. The source mirror is not a complete redistributable Humanoit release. Review all separate terms before using optional third-party runtimes or assets.
