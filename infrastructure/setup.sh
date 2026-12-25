#!/bin/sh
# Creates infrastructure/.env with random secrets. Never changes a secret
# already there (a new database password would lock the API out of the
# existing database); a secret added by a later version is appended.
set -eu
cd "$(dirname "$0")"
umask 077 # readable by its owner only

if [ ! -e .env ]; then
  sed -e "s|^POSTGRES_PASSWORD=\$|POSTGRES_PASSWORD=$(openssl rand -hex 24)|" \
      -e "s|^JWT_SECRET=\$|JWT_SECRET=$(openssl rand -hex 48)|" \
      -e "s|^TWO_FACTOR_KEY=\$|TWO_FACTOR_KEY=$(openssl rand -hex 48)|" \
      .env.example > .env
  echo "Created infrastructure/.env with random secrets. Keep a copy somewhere safe."
  exit 0
fi

# Added with two-step sign-in (phase 1, piece 7).
if ! grep -q '^TWO_FACTOR_KEY=.' .env; then
  printf '\n# Protects two-step sign-in. Changing it turns it off for everybody.\nTWO_FACTOR_KEY=%s\n' "$(openssl rand -hex 48)" >> .env
  echo "Added TWO_FACTOR_KEY to infrastructure/.env. Keep a copy somewhere safe."
else
  echo "infrastructure/.env already has every secret: nothing changed."
fi
