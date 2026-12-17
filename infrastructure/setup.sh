#!/bin/sh
# Creates infrastructure/.env with random secrets. Never overwrites one:
# a new database password would lock the API out of the existing database.
set -eu
cd "$(dirname "$0")"

if [ -e .env ]; then
  echo "infrastructure/.env already exists: nothing changed."
  exit 0
fi

umask 077 # readable by its owner only
sed -e "s|^POSTGRES_PASSWORD=\$|POSTGRES_PASSWORD=$(openssl rand -hex 24)|" \
    -e "s|^JWT_SECRET=\$|JWT_SECRET=$(openssl rand -hex 48)|" \
    .env.example > .env
echo "Created infrastructure/.env with random secrets. Keep a copy somewhere safe."
