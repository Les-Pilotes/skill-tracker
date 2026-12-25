#!/usr/bin/env bash
# The web host runs this every 5 minutes (cPanel > Cron Jobs). It does two things:
# 1. publish: if the "live" branch has changed on GitHub, copy app/ to the site.
#    GitHub moves "live" to a version of main only when all its tests pass.
# 2. awake: one small database request an hour, so Supabase does not pause the project.
# Nothing on the internet can trigger it, and it needs no secret.
# It prints only when something has failed for 15 minutes, then once a day: cron emails that.

REPO="${REPO:-/home/unwm2932/repositories/skill-tracker}"
SITE="${SITE:-/home/unwm2932/academy.les-pilotes.fr/app}"
STATE="${STATE:-/home/unwm2932/.skill-tracker-publish}"   # outside the website

publish() {
  set -euo pipefail
  cd "$REPO"
  git fetch -q origin live
  local new old f
  new="$(git rev-parse FETCH_HEAD)"
  old="$(cat "$STATE/published" 2>/dev/null || git rev-parse HEAD)"
  [ "$new" = "$(cat "$STATE/published" 2>/dev/null)" ] && return 0

  # Never publish an empty or partial site, and never touch a site folder that is not ours.
  for f in index.html login.html js/config.js; do
    git cat-file -e "$new:app/$f" || { echo "app/$f is missing from the new version"; return 1; }
  done
  [ -f "$SITE/index.html" ] || { echo "site folder not found: $SITE"; return 1; }

  [ -f "$STATE/published" ] || echo "$old" > "$STATE/published"
  git merge -q --ff-only "$new"
  cp -R app/. "$SITE/"
  # Files deleted from the repo are deleted from the site. Other files there are left alone.
  git diff -z --name-only --no-renames --diff-filter=D "$old" "$new" -- app |
    while IFS= read -r -d '' f; do rm -f "$SITE/${f#app/}"; done
  # Only now is it done: anything that failed above is tried again next time.
  echo "$new" > "$STATE/published"
  echo "$(date '+%F %T') published ${new:0:7}" >> "$STATE/log"
}

awake() {
  set -euo pipefail
  local hour url key
  hour="$(date +%Y%m%d%H)"
  [ "$hour" = "$(cat "$STATE/awake" 2>/dev/null)" ] && return 0
  # The site's own address and public key: the request can read nothing, but it reaches the database.
  url="$(sed -n "s/^const SUPABASE_URL = '\(.*\)';$/\1/p" "$SITE/js/config.js")"
  key="$(sed -n "s/^const SUPABASE_ANON_KEY = '\(.*\)';$/\1/p" "$SITE/js/config.js")"
  curl -sS --fail --max-time 20 -o /dev/null -H "apikey: $key" "$url/rest/v1/skills?select=id&limit=1"
  echo "$hour" > "$STATE/awake"
}

# Runs one task. Call it alone on its line: inside "if" or "||", bash would ignore errors.
attempt() {
  local error fails
  error="$( ("$1") 2>&1 )"
  if [ $? -eq 0 ]; then rm -f "$STATE/$1.fails"; return 0; fi
  fails=$(( $(cat "$STATE/$1.fails" 2>/dev/null || echo 0) + 1 ))
  echo "$fails" > "$STATE/$1.fails"
  if [ "$fails" -eq 3 ] || [ $(( fails % 288 )) -eq 0 ]; then
    echo "$(date '+%F %T') $1 FAILED: $error" >> "$STATE/log"
    echo "Pilotes Academy: $2"
    echo "$error"
    echo
  fi
  return 1
}

main() {
  mkdir -p "$STATE"
  # One run at a time. A lock left by a crash is ignored after 30 minutes.
  find "$STATE/lock" -maxdepth 0 -mmin +30 -exec rmdir {} \; 2>/dev/null
  mkdir "$STATE/lock" 2>/dev/null || exit 0
  trap 'rmdir "$STATE/lock"' EXIT

  local code=0
  attempt publish "publishing keeps failing. The site still shows the last version."
  [ $? -eq 0 ] || code=1
  attempt awake "the database does not answer. If it is paused, restore it on supabase.com."
  [ $? -eq 0 ] || code=1
  exit "$code"
}
# Read whole before running, because publishing can replace this very file.
main "$@"; exit
