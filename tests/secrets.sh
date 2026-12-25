#!/usr/bin/env bash
# Refuses keys and passwords in the files of the repo. Prints file names only, never the secret.
# The public Supabase key in app/js/config.js is meant to be public.
set -euo pipefail
cd "$(dirname "$0")/.."
FOUND=0
look() { # label, pattern, files to skip
  local files
  files="$(git grep -lIE "$2" -- . ':!tests/secrets.sh' ${3:+":!$3"} || true)"
  [ -z "$files" ] || { echo "FAIL: $1 in: $files"; FOUND=1; }
}
look "a Resend key" 're_[x_]*[A-Za-wyz0-9][A-Za-z0-9_]{15,}'
look "a Supabase secret key" 'sb_secret_[A-Za-z0-9]|sbp_[a-f0-9]{20}'
look "a JWT key" 'eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}' app/js/config.js
look "a database address with its password" 'postgres(ql)?://[^:/@ ]+:[^@$<{\[ ]{6,}@'
look "a private key" 'BEGIN [A-Z ]*PRIVATE KEY'
look "a Google client secret" 'GOCSPX-'
# The one allowed JWT must be the public one, never the service key.
ROLE="$(sed -n "s/^const SUPABASE_ANON_KEY = '[^.]*\.\([^.]*\)\..*/\1/p" app/js/config.js | python3 -c 'import sys,base64,json; p=sys.stdin.read().strip(); print(json.loads(base64.urlsafe_b64decode(p + "=" * (-len(p) % 4)))["role"])')"
[ "$ROLE" = anon ] || { echo "FAIL: the key in config.js is not the public one"; FOUND=1; }
[ "$FOUND" = 0 ] && echo "ok: no secrets found"
exit "$FOUND"
