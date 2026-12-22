#!/usr/bin/env bash
# Starts or stops the one development Postgres. Touches no other container.
set -euo pipefail
cd "$(dirname "$0")/.."
name=bid-desk-pg
if [ "${1:-}" = down ]; then
  docker stop "$name" >/dev/null && docker rm -v "$name" >/dev/null
  echo "stopped $name"
  exit 0
fi
set -a; . ./.env; set +a
port="${DATABASE_ADMIN_URL##*@127.0.0.1:}"; port="${port%%/*}"
# development data only: skipping the wait for the disk makes the tests many times faster
docker run -d --name "$name" --memory 256m -p "127.0.0.1:$port:5432" \
  -e POSTGRES_PASSWORD -e POSTGRES_DB=bid_desk postgres:16 \
  -c fsync=off -c synchronous_commit=off -c full_page_writes=off >/dev/null
# TCP, not the socket: the first-boot setup server only listens on the socket
for _ in $(seq 60); do
  docker exec "$name" pg_isready -q -h 127.0.0.1 -U postgres && echo "$name ready on $port" && exit 0
  sleep 1
done
echo "$name did not become ready" >&2
exit 1
