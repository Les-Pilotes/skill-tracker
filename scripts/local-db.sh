# Sourced by the other scripts: a throwaway PostgreSQL, deleted on exit.
# Needs PostgreSQL 17 or newer to read a Supabase export: brew install postgresql@17
for d in "${PG_BIN:-}" /opt/homebrew/opt/postgresql@1[789]/bin /usr/lib/postgresql/1[789]/bin /opt/homebrew/opt/postgresql@16/bin /usr/lib/postgresql/16/bin; do
  [ -n "$d" ] && [ -x "$d/initdb" ] && PG_BIN="$d" && break
done
[ -x "${PG_BIN:-}/initdb" ] || { echo "PostgreSQL not found. Run: brew install postgresql@17"; exit 1; }
export LC_ALL="${LC_ALL:-en_US.UTF-8}"   # macOS: PostgreSQL refuses to start without a locale
LOCAL_DIR="$(mktemp -d /tmp/skilldb.XXXXXX)"
trap '"$PG_BIN/pg_ctl" -D "$LOCAL_DIR/data" -m immediate stop >/dev/null 2>&1; rm -rf "$LOCAL_DIR"' EXIT
"$PG_BIN/initdb" -D "$LOCAL_DIR/data" -U postgres -A trust -E UTF8 --locale=C >/dev/null
"$PG_BIN/pg_ctl" -D "$LOCAL_DIR/data" -l "$LOCAL_DIR/log" -w -o "-c listen_addresses='' -k $LOCAL_DIR" start >/dev/null || { cat "$LOCAL_DIR/log"; exit 1; }
# env -i: never inherit the live connection settings or password.
local_psql() { env -i PATH="$PATH" "$PG_BIN/psql" -X -h "$LOCAL_DIR" -U postgres -d postgres "$@"; }
