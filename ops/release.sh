#!/bin/bash
set -euo pipefail
umask 077
[[ $EUID -eq 0 ]] || exit 1
[[ $# -eq 1 && "$1" =~ ^sha256:[a-f0-9]{64}$ ]] || exit 64
cd /opt/maison-miroir/ops
exec 9>/run/maison-miroir-release.lock
flock -n 9 || { echo RELEASE_ALREADY_RUNNING;exit 1; }
image="ghcr.io/ilyesse-soc/maisonmirroir@$1"
test -s secrets/app.env
test -s secrets/migrate.env
test -s .env
python3 /opt/maison-miroir/ops/preflight.py
previous="$(sed -n 's/^APP_IMAGE=//p' .env)"
[[ "$previous" =~ ^ghcr.io/ilyesse-soc/maisonmirroir@sha256:[a-f0-9]{64}$ ]] || exit 1
backup_image="$(sed -n 's/^BACKUP_IMAGE=//p' .env)"
[[ "$backup_image" =~ ^ghcr.io/ilyesse-soc/maisonmirroir-backup@sha256:[a-f0-9]{64}$ ]] || exit 1
postgres_image="$(sed -n 's/^POSTGRES_IMAGE=//p' .env)"
[[ "$postgres_image" =~ ^ghcr.io/ilyesse-soc/maisonmirroir-postgres@sha256:[a-f0-9]{64}$ ]] || exit 1
# The CI job passes its short-lived read-only registry token through encrypted SSH stdin.
IFS= read -r registry_user
IFS= read -r registry_token
IFS= read -r proxy_digest
[[ "$registry_user" =~ ^[a-zA-Z0-9-]{1,39}$ && -n "$registry_token" ]] || exit 1
[[ "$proxy_digest" =~ ^sha256:[a-f0-9]{64}$ ]] || exit 64
proxy_image="ghcr.io/ilyesse-soc/maisonmirroir-proxy@$proxy_digest"
registry_dir="$(mktemp -d /run/mm-ghcr.XXXXXX)"
trap 'rm -f -- "$registry_dir/config.json"; rmdir -- "$registry_dir"' EXIT
printf '%s' "$registry_token" | docker --config "$registry_dir" login ghcr.io --username "$registry_user" --password-stdin
unset registry_token
# A source-complete, verified backup/import is a separate pre-migration gate. A release never imports orders implicitly.
cp .env .env.previous
printf '%s\n' "$previous" > last-good-image
docker image inspect "$previous" >/dev/null && docker tag "$previous" maison-miroir:rollback
docker --config "$registry_dir" pull "$image"
docker --config "$registry_dir" pull "$proxy_image"
revision="$(docker image inspect "$image" --format '{{ index .Config.Labels "org.opencontainers.image.revision" }}')"
proxy_revision="$(docker image inspect "$proxy_image" --format '{{ index .Config.Labels "org.opencontainers.image.revision" }}')"
[[ "$revision" =~ ^[a-f0-9]{40}$ && "$proxy_revision" = "$revision" ]] || exit 1
docker --config "$registry_dir" pull "$backup_image"
docker --config "$registry_dir" pull "$postgres_image"
docker compose --env-file .env -f compose.yml run --rm --no-deps backup --once
echo VERIFIED_PREDEPLOY_DATABASE_BACKUP
APP_IMAGE="$image" PROXY_IMAGE="$proxy_image" docker compose --env-file .env -f compose.yml run --rm --no-deps migrate
sed -i "s|^APP_IMAGE=.*|APP_IMAGE=$image|" .env
grep -q '^PROXY_IMAGE=' .env || { echo PROXY_IMAGE_NOT_CONFIGURED >&2; cp .env.previous .env; exit 1; }
sed -i "s|^PROXY_IMAGE=.*|PROXY_IMAGE=$proxy_image|" .env
if ! docker compose --env-file .env -f compose.yml up -d --no-deps --no-build --wait --wait-timeout 150 app worker proxy;then
  cp .env.previous .env
  docker compose --env-file .env -f compose.yml up -d --no-deps --no-build --wait --wait-timeout 150 app worker proxy
  echo RELEASE_FAILED_CODE_ROLLED_BACK >&2
  exit 1
fi
echo RELEASE_HEALTHY
# Keep the previous image for rollback. Never prune volumes or reset the database during deployment.
