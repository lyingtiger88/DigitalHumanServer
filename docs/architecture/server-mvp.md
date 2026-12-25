# Server MVP

## Scope

This milestone proves a durable, authenticated job API and a fail-closed worker shell. It does not claim that character generation works yet.

## API

- `GET /health`: unauthenticated liveness/readiness snapshot.
- `POST /api/v1/jobs`: authenticated character-generation request; accepts a bounded JSON specification and returns HTTP 202.
- `GET /api/v1/jobs`: authenticated recent job list.
- `GET /api/v1/jobs/:id`: authenticated job state.

A request uses `baseCharacterId` to identify a project-owned DHC base, with optional `identity`, `heightCm`, `body`, `face`, `skin`, `hair`, `clothing`, `rig`, `animation` and `metadata` objects. Requests are limited to 64 KiB. Job records are written atomically to the configured data directory. In production, set `DHS_API_TOKEN`; the Docker Compose deployment refuses to start without it.

The API requires `<DHS_CHARACTERS_DIR>/<baseCharacterId>.dhc` to exist and validates its manifest, file hashes, mesh buffers, skin weights and skeleton before queueing. Docker Compose mounts the ignored, project-owned `character/library/` directory read-only at `/characters`. Package creation and worker-side generation remain separate steps.

## Worker behavior

The worker deliberately marks queued jobs as `blocked` until the Humanoit adapter has passed unattended open/edit/save tests. It never reports a successful generation without a real engine result.

## Next integration gate

1. Install Node 22.12+ and system browser dependencies on Linux.
2. Build the upstream editor and run its public test suite.
3. Start Companion bound to loopback only.
4. Establish a controlled browser session and MCP permissions.
5. Prove create/open/edit/save/reopen against a project-owned test character.
6. Replace the fail-closed worker with a bounded adapter that records artifacts and logs.
