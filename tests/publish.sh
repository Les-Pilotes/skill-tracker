#!/usr/bin/env bash
# Publishing test: a pretend GitHub and a pretend site, in a temporary folder.
set -euo pipefail
cd "$(dirname "$0")/.."
SCRIPT="$PWD/scripts/publish.sh"
T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
export GIT_CONFIG_GLOBAL=/dev/null GIT_AUTHOR_NAME=test GIT_AUTHOR_EMAIL=test@example.invalid GIT_COMMITTER_NAME=test GIT_COMMITTER_EMAIL=test@example.invalid
export REPO="$T/server" SITE="$T/site/app" STATE="$T/state"
ok() { echo "ok: $1"; }
no() { echo "FAIL: $1"; exit 1; }
run() { set +e; OUT="$(bash "$REPO/scripts/publish.sh" 2>&1)"; CODE=$?; set -e; }
push() { git -C "$T/dev" add -A; git -C "$T/dev" commit -qm "$1"; git -C "$T/dev" push -q origin main; }
published() { cat "$STATE/published"; }

# main holds an old version of the site, already on the server.
git init -q --bare "$T/github.git"; git -C "$T/github.git" symbolic-ref HEAD refs/heads/main
git clone -q "$T/github.git" "$T/dev" 2>/dev/null; git -C "$T/dev" checkout -q -B main
mkdir -p "$T/dev/app/js" "$T/dev/scripts" "$SITE"
cp "$SCRIPT" "$T/dev/scripts/"
for f in index.html login.html js/config.js "old page.php"; do echo v1 > "$T/dev/app/$f"; done
push v1
git clone -q "$T/github.git" "$REPO"
cp -R "$REPO/app/." "$SITE/"; echo host > "$SITE/.htaccess"

echo v2 > "$T/dev/app/index.html"; echo new > "$T/dev/app/new.html"; rm "$T/dev/app/old page.php"
echo "# newer script" >> "$T/dev/scripts/publish.sh"; push v2; run
[ "$CODE" = 0 ] && [ -z "$OUT" ] || no "first publish ($OUT)"
[ "$(cat "$SITE/index.html")" = v2 ] && [ -f "$SITE/new.html" ] || no "changes copied"
ok "a change on main is published, silently"
[ ! -e "$SITE/old page.php" ] || no "deleted file"; ok "a file deleted from the repo leaves the site"
[ "$(cat "$SITE/.htaccess")" = host ] || no "host file"; ok "the host's own files are left alone"
grep -q "newer script" "$REPO/scripts/publish.sh" || no "self update"; ok "the script updates itself"

echo local > "$SITE/new.html"; run
[ "$CODE" = 0 ] && [ "$(cat "$SITE/new.html")" = local ] || no "nothing new"; ok "nothing new: nothing is copied"

mkdir "$STATE/lock"; echo v3 > "$T/dev/app/index.html"; push v3; run
[ "$CODE" = 0 ] && [ "$(cat "$SITE/index.html")" = v2 ] || no "lock"; ok "two runs never overlap"
touch -t 202001010000 "$STATE/lock"; run
[ "$(cat "$SITE/index.html")" = v3 ] && [ ! -e "$STATE/lock" ] || no "old lock"; ok "a lock left by a crash does not block forever"

BEFORE="$(published)"; echo v4 > "$T/dev/app/index.html"; push v4
chmod 444 "$SITE/index.html"; [ "$(id -u)" != 0 ] || no "do not run this test as root"
run; [ "$CODE" = 1 ] && [ -z "$OUT" ] && [ "$(published)" = "$BEFORE" ] || no "copy failure"
chmod 644 "$SITE/index.html"; run
[ "$CODE" = 0 ] && [ "$(cat "$SITE/index.html")" = v4 ] && [ ! -e "$STATE/fails" ] || no "retry"; ok "a failed copy is tried again"

mv "$T/github.git" "$T/away"; MAILS=0
for i in 1 2 3 4 5; do run; [ "$CODE" = 1 ] || no "outage"; [ -z "$OUT" ] || MAILS=$((MAILS + 1)); done
mv "$T/away" "$T/github.git"
[ "$MAILS" = 1 ] && [ "$(cat "$SITE/index.html")" = v4 ] || no "outage: $MAILS emails"; ok "GitHub down: the site stays, one single email"
run; [ "$CODE" = 0 ] || no "recovery"; ok "GitHub back: it recovers alone"

rm "$T/dev/app/login.html"; push broken; run
[ "$CODE" = 1 ] && [ -f "$SITE/login.html" ] || no "broken site"; ok "a main without the login page is not published"
