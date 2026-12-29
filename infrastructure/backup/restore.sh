#!/bin/sh
# Restores one backup. Stop the API first:
#   docker compose stop backend
#   docker compose run --rm restore                    lists the backups
#   docker compose run --rm restore 2027-01-31T023000  restores that one
#   docker compose up -d
#
# Nothing is destroyed. The backup is loaded into a new database; only when
# that worked does it take the place of the current one, which stays on the
# server as elnouzalaa_before_<time>. Files missing from the disk come back;
# files added since the backup stay.
set -eu
export PGHOST=db PGUSER="$POSTGRES_USER" PGPASSWORD="$POSTGRES_PASSWORD"

if [ $# -eq 0 ]; then
  echo "Backups:"
  ls -1 /backups | grep '^20' || echo "  (none)"
  exit 0
fi

from=/backups/$1
[ -f "$from/database.dump" ] && [ -f "$from/files.tar.gz" ] || { echo "No complete backup named $1" >&2; exit 1; }

sql() { psql --dbname=postgres --no-psqlrc --quiet --tuples-only --no-align --set=ON_ERROR_STOP=1 "$@"; }

if [ "$(sql -c "SELECT count(*) FROM pg_stat_activity WHERE datname = '$POSTGRES_DB'")" != 0 ]; then
  echo "The database is in use. Stop the API first: docker compose stop backend" >&2
  exit 1
fi

echo "Loading $1 into a new database..."
dropdb --if-exists "${POSTGRES_DB}_restoring"
createdb "${POSTGRES_DB}_restoring"
pg_restore --exit-on-error --single-transaction --no-owner --no-privileges --dbname="${POSTGRES_DB}_restoring" "$from/database.dump"

echo "Restoring the files..."
tar -xzf "$from/files.tar.gz" -C /data/files

before=${POSTGRES_DB}_before_$(date +%Y%m%d_%H%M%S)
sql --single-transaction \
  -c "ALTER DATABASE \"$POSTGRES_DB\" RENAME TO \"$before\"" \
  -c "ALTER DATABASE \"${POSTGRES_DB}_restoring\" RENAME TO \"$POSTGRES_DB\""

echo "Done. The previous database is kept as $before."
echo "Start the API again: docker compose up -d"
