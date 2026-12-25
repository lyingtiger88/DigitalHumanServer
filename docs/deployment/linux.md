# Linux deployment

## Preflight

Run the read-only host probe before deploying:

```bash
node scripts/server/preflight.mjs
```

It reports Node, browser, RAM, CPU, CUDA/Vulkan visibility, loopback ports and available data volume. Missing GPU tools are warnings, not API blockers. This is a host diagnostic; it does not install packages or claim the Humanoit engine is ready.

## API container

Requirements: Docker Engine, Docker Compose plugin and OpenSSL. The installer does not install Docker or change firewall rules. From the repository root:

```bash
bash deploy/install-linux.sh
docker compose --env-file .env -f deploy/compose.yaml ps
curl http://127.0.0.1:8787/health
```

The installer creates a random token in `.env` if one is not already configured, restricts that file to the current user, creates `character/library/`, builds the API image and starts the API and fail-closed worker.

Place each project-owned package at `character/library/<id>.dhc/` before submitting jobs. The API validates the package from this directory; the container mounts it read-only. No character package is included in the repository.

The API binds to loopback on the host. Put it behind an HTTPS reverse proxy before remote access. Do not expose port 8787 directly to the public internet.

## API smoke test

```bash
TOKEN="$(grep '^DHS_API_TOKEN=' .env | cut -d= -f2-)"
curl -sS -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"baseCharacterId":"studio-base","heightCm":178}' \
  http://127.0.0.1:8787/api/v1/jobs
```

The response is a queued job, not a generated character. The worker is intentionally fail-closed until the Humanoit adapter is proven on the target Linux host.

## Humanoit engine gate

After cloning the repository, verify the Linux Companion process without installing any character packs:

```bash
npm ci
npm run probe-humanoit --prefix server
```

This checks the Companion status endpoint and MCP capability discovery on the current host. It does not prove browser pairing, character editing or generation.

Do not expose Companion on a public interface. It is a local control bridge and must remain loopback-only. Before enabling generation, verify:
- browser origin pairing and explicit control permissions;
- Companion native capability detection;
- project storage isolation per job;
- open, edit, save and reopen of a project-owned base character;
- timeouts, worker cleanup and crash recovery;
- no use of unlicensed upstream character packs or artwork.
