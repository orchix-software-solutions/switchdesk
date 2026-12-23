#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

PG_BIN="${PG_BIN:-/opt/homebrew/opt/postgresql@17/bin}"
[ -x "$PG_BIN/initdb" ] || PG_BIN="$(dirname "$(command -v initdb)")"
PORT="${TEST_DB_PORT:-54329}"
WORK="$(mktemp -d "${TEST_DB_DIR:-${TMPDIR:-/tmp}}/sd-db.XXXXXX")"
DATA="$WORK/data"
STARTED=0

cleanup() {
  if [ "$STARTED" = 1 ]; then "$PG_BIN/pg_ctl" -D "$DATA" -m immediate stop >/dev/null 2>&1 || true; fi
  rm -rf "$WORK"
}
trap cleanup EXIT

"$PG_BIN/initdb" -D "$DATA" -U postgres --auth=trust -E UTF8 --no-locale >/dev/null
"$PG_BIN/pg_ctl" -D "$DATA" -w -l "$WORK/server.log" \
  -o "-p $PORT -c listen_addresses='' -c unix_socket_directories='$WORK' -c fsync=off -c max_connections=200" start >/dev/null
STARTED=1

export PGHOST="$WORK" PGPORT="$PORT" PGUSER=postgres PGDATABASE=postgres
psql() { "$PG_BIN/psql" -X -q -v ON_ERROR_STOP=1 "$@"; }
quiet() { grep -v '^$' || true; }

psql -f supabase/tests/shim.sql
for f in supabase/migrations/*.sql; do
  echo "migration: $f"
  psql -1 -f "$f"
done
psql -f supabase/tests/helpers.sql

psql -t -A -f supabase/tests/isolation.sql | quiet

psql -f supabase/tests/concurrency.sql
"$PG_BIN/pgbench" -n -c 50 -j 10 -t 1 -f supabase/tests/concurrent_tickets.pgbench >/dev/null
"$PG_BIN/pgbench" -n -c 50 -j 10 -t 1 -f supabase/tests/concurrent_idempotency.pgbench >/dev/null
psql -t -A -f supabase/tests/concurrency_check.sql | quiet
