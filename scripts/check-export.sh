#!/usr/bin/env bash
# Proves an export is complete: restores it locally and compares every table's
# row count and checksum with what the live database reported. Never goes online.
# Then rehearses the database changes still to come, and the access checks, on that copy.
set -euo pipefail
cd "$(dirname "$0")/.."
umask 077
OUT="$(cd "${1:?Usage: ./scripts/check-export.sh <export folder>}" && pwd)"
RESTORE=""
for d in /opt/homebrew/opt/libpq/bin /opt/homebrew/opt/postgresql@1[789]/bin /usr/lib/postgresql/1[789]/bin; do
  [ -x "$d/pg_restore" ] && RESTORE="$d/pg_restore"
done
[ -n "$RESTORE" ] || { echo "pg_restore 17+ not found. Run: brew install libpq"; exit 1; }
. scripts/local-db.sh
local_psql -q -v ON_ERROR_STOP=1 >/dev/null <<'SQL'
DROP SCHEMA public CASCADE;
CREATE SCHEMA extensions;
CREATE EXTENSION pgcrypto SCHEMA extensions;
CREATE EXTENSION "uuid-ossp" SCHEMA extensions;
CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
CREATE ROLE supabase_admin; CREATE ROLE supabase_auth_admin; CREATE ROLE dashboard_user;
SQL
# Some Supabase-only statements may fail locally; the comparison below decides.
env -i PATH="$PATH" "$RESTORE" -h "$LOCAL_DIR" -U postgres -d postgres --no-owner "$OUT/database.dump" 2> "$OUT/restore-messages.txt" || true
local_psql -q -c "CREATE SCHEMA IF NOT EXISTS public" 2>/dev/null
# PostgreSQL 16 does not know MAINTAIN and skips the whole group of permissions: replay them without it.
env -i PATH="$PATH" "$RESTORE" --schema-only -f - "$OUT/database.dump" | sed -nE '/^GRANT .*;$/{s/,MAINTAIN//;p;}' | local_psql -q >> "$OUT/restore-messages.txt" 2>&1
local_psql -q -v ON_ERROR_STOP=1 -f scripts/fingerprint.sql > "$OUT/restored-fingerprint.txt"
if ! diff "$OUT/live-fingerprint.txt" "$OUT/restored-fingerprint.txt" > "$OUT/differences.txt"; then
  echo "EXPORT NOT PROVEN: these tables differ between live and restored copy:"
  sed -nE 's/^[<>] ([^ ]+) ([0-9]+) .*/  \1 (\2 rows)/p' "$OUT/differences.txt" | sort -u
  exit 1
fi
rm -f "$OUT/differences.txt"
grep -q '^auth.users ' "$OUT/live-fingerprint.txt" || { echo "EXPORT NOT PROVEN: accounts are missing"; exit 1; }
echo; echo "EXPORT COMPLETE AND READABLE. Rows per table:"
awk '$2 > 0 { printf "  %-32s %s\n", $1, $2 }' "$OUT/live-fingerprint.txt"
echo "  files in Supabase storage:       $(cat "$OUT/storage-files-count.txt" 2>/dev/null || echo unknown)  (not included in this export)"
local_psql -q -f scripts/accounts.sql > "$OUT/accounts.txt"
local_psql -q -v ON_ERROR_STOP=1 -f scripts/rules.sql > "$OUT/restored-rules.txt"
if ! diff <(LC_ALL=C sort "$OUT/live-rules.txt") <(LC_ALL=C sort "$OUT/restored-rules.txt") > "$OUT/rules-differences.txt"; then
  echo; echo "The access rules of this copy differ from the live ones, see $OUT/rules-differences.txt"
  echo "The export itself is complete. Do not change the live database."
  exit 1
fi
rm -f "$OUT/rules-differences.txt"
echo; echo "Rehearsal of the database changes on this copy:"
CHANGES=(-f supabase/migrations/003_lock_roles.sql)       # safe to run twice
[ "$(local_psql -At -c "SELECT to_regclass('public.missions') IS NULL")" = t ] && CHANGES+=(-f supabase/migrations/004_missions.sql)
if ! local_psql -q -v ON_ERROR_STOP=1 "${CHANGES[@]}" -f tests/access.sql >"$OUT/rehearsal.txt" 2>&1; then
  echo "  NOT passing, see $OUT/rehearsal.txt"
  echo "  The export itself is complete. Do not change the live database."
  exit 1
fi
echo "  every access check passes"
echo; echo "Saved in $OUT"
echo "It holds personal data: never copy it into the repo."
