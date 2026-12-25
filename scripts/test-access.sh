#!/usr/bin/env bash
# Builds the database from the repo and checks who can do what.
# UNTIL=002 stops after that migration (used to show the hole before the fix).
set -euo pipefail
cd "$(dirname "$0")/.."
. scripts/local-db.sh
local_psql -q -v ON_ERROR_STOP=1 -f tests/supabase-stub.sql
for f in supabase/migrations/*.sql; do
  local_psql -q -v ON_ERROR_STOP=1 -f "$f"
  [ "$(basename "$f" | cut -c1-3)" = "${UNTIL:-}" ] && break
done
if [ -n "${RULES_OUT:-}" ]; then local_psql -f scripts/rules.sql > "$RULES_OUT"; else local_psql -f tests/access.sql; fi
