#!/bin/sh
# Check for a release and keep the last healthy image available for rollback.
set -eu
cd "$(dirname "$0")"

failed_file="${STATE_DIRECTORY:-/var/lib/corefactory-update}/rejected-image"
candidate_ref=corefactory-deploy:candidate
rollback_ref=corefactory-deploy:rollback

start_image()
{
  COREFACTORY_IMAGE="$1" docker compose up -d --pull never --wait --wait-timeout 90 corefactory
}

health()
{
  docker container inspect -f '{{.State.Health.Status}}' corefactory 2>/dev/null
}

rollback()
{
  if docker image inspect "$rollback_ref" >/dev/null 2>&1 && start_image "$rollback_ref"; then
    echo "CoreFactory restored the previous healthy image."
  else
    echo "CoreFactory could not restore the previous image." >&2
  fi
  exit 1
}

target=$(docker compose config --images)
docker compose pull --quiet corefactory
candidate=$(docker image inspect -f '{{.Id}}' "$target")
running=$(docker container inspect -f '{{.Image}}' corefactory 2>/dev/null || true)
status=$(health || true)

if [ "$candidate" = "$running" ] && [ "$status" = healthy ]; then
  exit 0
fi

if [ -f "$failed_file" ] && [ "$(cat "$failed_file")" = "$candidate" ]; then
  if [ "$status" != healthy ]; then
    rollback
  fi
  exit 0
fi

if [ "$status" = healthy ]; then
  docker image tag "$running" "$rollback_ref"
fi

docker image tag "$candidate" "$candidate_ref"
if start_image "$candidate_ref"; then
  rm -f "$failed_file"
  echo "CoreFactory updated to $target ($candidate)."
  docker image prune -f --filter "label=org.opencontainers.image.title=corefactory" >/dev/null || true
  exit 0
fi

printf '%s\n' "$candidate" > "$failed_file"
echo "CoreFactory rejected $target ($candidate) after startup or health check failed." >&2
rollback
