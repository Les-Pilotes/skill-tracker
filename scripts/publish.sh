#!/usr/bin/env bash
# Publishes the site. The web host runs this every 5 minutes (cPanel > Cron Jobs):
# if main has changed on GitHub, the files in app/ are copied to the site.
# Nothing on the internet can trigger it, and it needs no key: the repo is public.
# It prints only when publishing has failed 3 times in a row, so cron emails once.

REPO="${REPO:-/home/unwm2932/repositories/skill-tracker}"
SITE="${SITE:-/home/unwm2932/academy.les-pilotes.fr/app}"
STATE="${STATE:-/home/unwm2932/.skill-tracker-publish}"   # outside the website

publish() {
  set -euo pipefail
  cd "$REPO"
  git fetch -q origin main
  local new old f
  new="$(git rev-parse origin/main)"
  old="$(cat "$STATE/published" 2>/dev/null || git rev-parse HEAD)"
  [ "$new" = "$(cat "$STATE/published" 2>/dev/null)" ] && return 0

  # Never publish an empty or partial site, and never touch a site folder that is not ours.
  for f in index.html login.html js/config.js; do
    git cat-file -e "$new:app/$f" || { echo "app/$f is missing from main"; return 1; }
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

main() {
  mkdir -p "$STATE"
  # One run at a time. A lock left by a crash is ignored after 30 minutes.
  find "$STATE/lock" -maxdepth 0 -mmin +30 -exec rmdir {} \; 2>/dev/null
  mkdir "$STATE/lock" 2>/dev/null || exit 0
  trap 'rmdir "$STATE/lock"' EXIT

  local error fails
  error="$( (publish) 2>&1 )"
  if [ $? -eq 0 ]; then rm -f "$STATE/fails"; exit 0; fi
  fails=$(( $(cat "$STATE/fails" 2>/dev/null || echo 0) + 1 ))
  echo "$fails" > "$STATE/fails"
  if [ "$fails" -eq 3 ]; then
    echo "$(date '+%F %T') FAILED: $error" >> "$STATE/log"
    echo "Pilotes Academy: publishing has failed 3 times in a row. The site still shows the last version."
    echo "$error"
  fi
  exit 1
}
# Read whole before running, because publishing can replace this very file.
main "$@"; exit
