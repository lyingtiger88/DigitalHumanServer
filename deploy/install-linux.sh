#!/usr/bin/env bash
set -euo pipefail
umask 077

ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

if [[ "$(uname -s)" != "Linux" ]]; then
  echo "This installer targets Linux hosts." >&2
  exit 1
fi
if ! command -v docker >/dev/null 2>&1 || ! docker compose version >/dev/null 2>&1; then
  echo "Docker Engine and the Docker Compose plugin are required. Install them first." >&2
  exit 1
fi
if ! docker info >/dev/null 2>&1; then
  echo "Docker daemon is unavailable or this user lacks permission." >&2
  exit 1
fi
if ! command -v openssl >/dev/null 2>&1; then
  echo "OpenSSL is required to generate the API token." >&2
  exit 1
fi

if [[ ! -f .env ]]; then
  printf 'DHS_API_TOKEN=%s\n' "$(openssl rand -hex 32)" > .env
  chmod 600 .env
elif ! grep -q '^DHS_API_TOKEN=.' .env; then
  printf '\nDHS_API_TOKEN=%s\n' "$(openssl rand -hex 32)" >> .env
  chmod 600 .env
else
  chmod 600 .env
fi

mkdir -p character/library
chmod 755 character/library

docker compose --env-file .env -f deploy/compose.yaml up -d --build

if command -v curl >/dev/null 2>&1; then
  healthy=0
  for _ in $(seq 1 30); do
    if curl --fail --silent http://127.0.0.1:8787/health >/dev/null; then healthy=1; break; fi
    sleep 2
  done
  if [[ "$healthy" != "1" ]]; then
    docker compose --env-file .env -f deploy/compose.yaml logs --tail=80 api worker
    echo "API health check failed." >&2
    exit 1
  fi
fi

echo "DigitalHumanServer API: http://127.0.0.1:8787"
echo "Health: http://127.0.0.1:8787/health"
echo "API token: $ROOT/.env"
echo "Character packages: $ROOT/character/library/"
echo "Generation remains blocked until the Humanoit adapter passes unattended character tests."
