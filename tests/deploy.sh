#!/usr/bin/env bash
# The publishing script must refuse forged calls, and every call when it has no secret.
# Uses a copy with an invented secret and a "ping" event, so nothing is published.
set -euo pipefail
cd "$(dirname "$0")/.."
T="$(mktemp -d)"; PID=""
trap '[ -n "$PID" ] && kill "$PID" 2>/dev/null; rm -rf "$T"' EXIT
sed "s#/home/unwm2932/.skill-tracker-deploy-secret#$T/secret#" app/deploy.php > "$T/deploy.php"
grep -q "$T/secret" "$T/deploy.php"
PORT=8766; php -S 127.0.0.1:$PORT -t "$T" >/dev/null 2>&1 & PID=$!
sleep 1
call() { curl -s -o /dev/null -w '%{http_code}' -X POST -H "X-GitHub-Event: ping" -H "X-Hub-Signature-256: sha256=$1" -d '{}' "http://127.0.0.1:$PORT/deploy.php"; }
sign() { printf '{}' | openssl dgst -sha256 -hmac "$1" | sed 's/.*= *//'; }
want() { if [ "$2" = "$3" ]; then echo "ok: $1"; else echo "FAIL: $1 (got $2, wanted $3)"; exit 1; fi; }
KEY="invented-secret-for-this-test-0123456789"
want "no secret on the server: refused" "$(call "$(sign '')")" 503
printf '%s\n' "$KEY" > "$T/secret"
want "forged signature: refused" "$(call "$(sign 'wrong')")" 403
want "correct signature: accepted" "$(call "$(sign "$KEY")")" 200
