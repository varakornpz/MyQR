#!/usr/bin/env bash
set -euo pipefail
# Run from the server deployment directory; .env is never delivered by CI.
phase=${1:?prepare or activate}
release=${2:?immutable git SHA}
image=${3:?GHCR repository}
[[ "$release" =~ ^[0-9a-f]{40}$ ]] || { echo 'Invalid release'; exit 1; }
[[ "$image" =~ ^ghcr.io/[a-z0-9._/-]+$ ]] || { echo 'Invalid registry image'; exit 1; }
[[ -f .env ]] || { echo 'Create server .env from .env.example first'; exit 1; }
export APP_IMAGE="$image" DB_IMAGE="${image}-postgres" DB_IMAGE_TAG=17
compose() { docker compose --env-file .env -f compose.yml "$@"; }
case "$phase" in
  prepare)
    # Immutable image is tested/migrated before CI publishes the watched latest tag.
    export IMAGE_TAG="$release"
    compose pull db seaweedfs migrate storage-init upload-init
    compose up -d --no-build db seaweedfs
    compose run --rm --no-deps migrate
    compose run --rm --no-deps storage-init
    compose run --rm --no-deps upload-init
    ;;
  activate)
    export IMAGE_TAG=latest
    compose pull app worker
    # Recreate applies changed host ports/env as well as new images. Existing
    # Watchtower keeps monitoring these labeled containers between deployments.
    compose up -d --no-build --no-deps app worker
    for attempt in $(seq 1 30); do
      if compose exec -T app bun -e 'const r=await fetch("http://127.0.0.1:3000/api/health");if(!r.ok)process.exit(1)' >/dev/null 2>&1; then exit 0; fi
      sleep 2
    done
    echo 'Application health check failed'; exit 1
    ;;
  *) echo 'Unknown deployment phase'; exit 1 ;;
esac
