#!/usr/bin/env bash
set -euo pipefail
umask 077

ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

if [[ "$(uname -s)" != "Linux" ]]; then
  echo "This installer targets Linux hosts." >&2
  exit 1
fi
if ! command -v docker >/dev/null 2>&1; then
  echo "Docker Engine is required. Install Docker Engine and the Compose plugin first." >&2
  exit 1
fi
if ! docker compose version >/dev/null 2>&1; then
  echo "Docker Compose plugin is required: docker compose." >&2
  exit 1
fi
if ! docker info >/dev/null 2>&1; then
  echo "Docker daemon is unavailable or this user lacks permission. Check the daemon and group access." >&2
  exit 1
fi
if ! command -v openssl >/dev/null 2>&1; then
  echo "OpenSSL is required to generate the API token." >&2
  exit 1
fi

if [[ ! -f .env ]]; then
  token="$(openssl rand -hex 32)"
  printf 'DHS_API_TOKEN=%s\n' "$token" > .env
  chmod 600 .env
  echo "Created .env with a new API token (file mode 600)."
elif ! grep -q '^DHS_API_TOKEN=.' .env; then
  token="$(openssl rand -hex 32)"
  printf '\nDHS_API_TOKEN=%s\n' "$token" >> .env
  chmod 600 .env
  echo "Added a new API token to the existing .env."
else
  chmod 600 .env
  echo "Using the existing DHS_API_TOKEN from .env."
fi

mkdir -p character/library
chmod 755 character/library

docker compose --env-file .env -f deploy/compose.yaml up -d --build

if command -v curl >/dev/null 2>&1; then
  healthy=0
  for _ in $(seq 1 30); do
    if curl --fail --silent http://127.0.0.1:8787/health >/dev/null; then
      healthy=1
      break
    fi
    sleep 2
  done
  if [[ "$healthy" != "1" ]]; then
    docker compose --env-file .env -f deploy/compose.yaml logs --tail=80 api worker
    echo "API health check failed." >&2
    exit 1
  fi
else
  echo "curl is not installed; container health checks will report service status."
fi

echo
echo "DigitalHumanServer API is running on http://127.0.0.1:8787"
echo "Health: http://127.0.0.1:8787/health"
echo "API token is stored in $ROOT/.env"
echo "Generation is intentionally blocked until the Linux Humanoit adapter and DHC base package are validated."
