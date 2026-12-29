#!/bin/sh
# Backs up the database and the uploaded files. Runs in the `backup` service:
#   daily  every night at BACKUP_TIME, and at start if the last one is old
#   now    one backup, at once
#
# A backup is a folder /backups/<date>T<time>/ with:
#   database.dump   pg_dump custom format
#   files.tar.gz    the uploaded files
# It gets its final name only when complete and readable, so a folder named
# 20... is always usable.
set -eu
umask 077
export PGHOST=db PGUSER="$POSTGRES_USER" PGPASSWORD="$POSTGRES_PASSWORD" PGDATABASE="$POSTGRES_DB"

say() { echo "$(date '+%F %T') backup: $*"; }

backup_now() {
  name=$(date '+%FT%H%M%S')
  work=/backups/.partial-$name
  rm -rf /backups/.partial-*
  mkdir -p "$work" || return 1

  # The database first: every file it mentions is then already on disk.
  pg_dump --format=custom --file="$work/database.dump" || return 1
  tar -czf "$work/files.tar.gz" -C /data/files . || return 1

  # Read both back before trusting them.
  pg_restore --list "$work/database.dump" > /dev/null || return 1
  tar -tzf "$work/files.tar.gz" > /dev/null || return 1

  mv "$work" "/backups/$name" || return 1
  say "done: $name ($(du -sh "/backups/$name" | cut -f1))"

  # Old ones go only after a new one succeeded.
  find /backups -mindepth 1 -maxdepth 1 -type d -name '20*' -mtime "+$BACKUP_KEEP_DAYS" -exec rm -rf {} +
}

seconds_until_next() {
  now=$(date +%s)
  next=$(date -d "$(date +%F) $BACKUP_TIME" +%s)
  [ "$next" -gt "$now" ] || next=$((next + 86400))
  echo $((next - now))
}

case "${1:-}" in
  now) backup_now ;;
  daily)
    if ! find /backups -mindepth 1 -maxdepth 1 -name '20*' -mmin -1440 | grep -q .; then
      backup_now || say "FAILED"
    fi
    while :; do
      sleep "$(seconds_until_next)"
      until backup_now; do
        say "FAILED, trying again in 10 minutes"
        sleep 600
      done
    done
    ;;
  *) echo "Usage: backup.sh daily|now" >&2; exit 2 ;;
esac
