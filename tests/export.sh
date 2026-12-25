#!/usr/bin/env bash
# Exports a fake "live" database with invented rows, checks the proof passes,
# then damages the export and checks the proof fails.
set -euo pipefail
cd "$(dirname "$0")/.."
. scripts/local-db.sh
local_psql -q -v ON_ERROR_STOP=1 -f tests/supabase-stub.sql -f supabase/migrations/001_schema.sql -f supabase/migrations/002_email_tracking.sql
local_psql -q -v ON_ERROR_STOP=1 <<'SQL'
ALTER TABLE auth.users ADD raw_app_meta_data JSONB, ADD created_at TIMESTAMPTZ DEFAULT now(), ADD last_sign_in_at TIMESTAMPTZ;
CREATE TABLE auth.identities (id UUID, user_id UUID);
INSERT INTO auth.users (id, email) SELECT gen_random_uuid(), 'invented' || i || '@example.invalid' FROM generate_series(1, 5) i;
INSERT INTO people (name, role) SELECT E'Prénom "Nom", \n' || i, 'Stagiaire' FROM generate_series(1, 5) i;
INSERT INTO profiles (id, role) SELECT id, 'manager' FROM auth.users LIMIT 1;
SQL
export EXPORT_DIR="$LOCAL_DIR/exports"
./scripts/export.sh "$LOCAL_DIR"
OUT="$(ls -d "$EXPORT_DIR"/*/)"
grep -q 'invented1@example.invalid' "$OUT/csv/auth.users.csv"
sed -i.bak 's/^public.people 5/public.people 6/' "$OUT/live-fingerprint.txt"
if ./scripts/check-export.sh "$OUT" > "$LOCAL_DIR/damaged.txt"; then echo "FAIL: an incomplete export was accepted"; exit 1; fi
grep -q 'public.people' "$LOCAL_DIR/damaged.txt"
echo "ok: a complete export is accepted and an incomplete one is refused"
