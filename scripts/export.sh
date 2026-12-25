#!/usr/bin/env bash
# Full export of the live database (app tables + accounts), then proof that it
# can be read back. Reads only. Writes outside the repo.
#
#   ./scripts/export.sh <host shown in Supabase under Connect > Session pooler>
#
# The database password is typed in the terminal. It is not shown or stored.
set -euo pipefail
cd "$(dirname "$0")/.."
umask 077

HOST="${1:-}"
[ -n "$HOST" ] || { echo "Usage: ./scripts/export.sh <session pooler host>"; exit 1; }
REF="$(sed -nE "s#.*https://([a-z0-9]+)\.supabase\.co.*#\1#p" app/js/config.js | head -1)"
export PGHOST="$HOST" PGPORT=5432 PGDATABASE=postgres PGCONNECT_TIMEOUT=15
case "$HOST" in
  /*)       export PGUSER=postgres ;;                      # local socket, used by the tests
  *pooler*) export PGUSER="postgres.$REF" PGSSLMODE=require ;;
  *)        export PGUSER=postgres PGSSLMODE=require ;;
esac
if [ "${HOST#/}" = "$HOST" ]; then
  printf 'Database password (nothing will appear while you type): '
  read -rs PGPASSWORD; echo; export PGPASSWORD
fi

CLIENT=""
for d in /opt/homebrew/opt/libpq/bin /opt/homebrew/opt/postgresql@1[789]/bin /usr/lib/postgresql/1[789]/bin; do
  [ -x "$d/pg_dump" ] && CLIENT="$d"
done
[ -n "$CLIENT" ] || { echo "pg_dump 17+ not found. Run: brew install libpq"; exit 1; }

OUT="${EXPORT_DIR:-$HOME/skill-tracker-exports}/$(date +%Y-%m-%d_%H%M%S)"
case "$OUT/" in "$PWD"/*) echo "Refusing to export inside the repo."; exit 1 ;; esac
mkdir -p "$OUT/csv"

echo "1/4 Reading table contents"
"$CLIENT/psql" -X -q -v ON_ERROR_STOP=1 -f scripts/fingerprint.sql > "$OUT/live-fingerprint.txt"
echo "2/4 Full dump (structure, rules, rows, accounts)"
"$CLIENT/pg_dump" -Fc --schema=public --schema=auth -f "$OUT/database.dump"
echo "3/4 Readable copies (CSV) and access rules"
for t in $(cut -d' ' -f1 "$OUT/live-fingerprint.txt" | grep -E '^public\.|^auth\.(users|identities)$'); do
  "$CLIENT/psql" -X -q -v ON_ERROR_STOP=1 -c "\copy (SELECT * FROM $t) TO '$OUT/csv/$t.csv' CSV HEADER"
done
"$CLIENT/psql" -X -q -v ON_ERROR_STOP=1 -f scripts/rules.sql > "$OUT/live-rules.txt"
"$CLIENT/psql" -X -At -c "SELECT CASE WHEN to_regclass('storage.objects') IS NULL THEN 'none' ELSE (xpath('/row/c/text()', query_to_xml('select count(*) as c from storage.objects', false, true, '')))[1]::text END" > "$OUT/storage-files-count.txt" || echo unknown > "$OUT/storage-files-count.txt"
unset PGPASSWORD PGHOST PGPORT PGUSER PGDATABASE PGSSLMODE
echo "4/4 Restoring into a throwaway local database to check it"
./scripts/check-export.sh "$OUT"
