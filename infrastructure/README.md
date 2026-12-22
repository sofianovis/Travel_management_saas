# Running the whole platform

Everything runs in containers with one command, the same way on localhost and
on the VPS. For day-to-day development keep using the root `docker-compose.yml`
and `npm run dev`; the two setups share nothing, not even the database.

| Service | What it does |
| --- | --- |
| `proxy` | Caddy, the only service reachable from outside. HTTPS; sends `/api/*` to the API and the rest to the website. |
| `frontend` | The website (Next.js). |
| `backend` | The API (NestJS). One instance only: the sign-in limits are counted in its memory. |
| `migrate` | Applies pending database migrations, then stops. The API starts only if it succeeds. |
| `db` | PostgreSQL 15, reachable only by the containers. |
| `backup` | Every night at 02:30 Algiers time: the database and the uploaded files. |

Run every command below from the `infrastructure/` folder.

## First start (localhost)

```sh
sh setup.sh                    # creates .env with random secrets (Git Bash on Windows)
docker compose up -d --build   # a few minutes the first time
```

Open http://localhost:8080. The database is new and empty:

1. Register your agency on the website.
2. Make that account the platform admin:
   ```sh
   docker compose exec backend node dist/cli/make-platform-admin.js you@example.com
   ```
3. Sign in again: the platform admin must set up two-step sign-in (a phone
   app such as Google Authenticator) and keep the recovery codes.
4. Open the platform administration, then the reference data, and add the
   airlines, hotels and airports.

Save the three secrets of `.env` somewhere outside this computer. After an
update, run `sh setup.sh` again: it adds a secret that a new version needs and
never changes the existing ones.

## Everyday commands

| | |
| --- | --- |
| State of every service | `docker compose ps` |
| Logs of the API | `docker compose logs -f backend` |
| Update to the current code | `docker compose up -d --build` |
| Stop, keeping the data | `docker compose down` |
| Platform admin lost phone and recovery codes | `docker compose exec backend node dist/cli/reset-two-factor.js you@example.com` |

Never run `docker compose down -v`: `-v` deletes the database and the files.
Before an update, make a backup (below); a migration cannot be undone.

**Finding a problem.** Each API response has an `X-Request-Id` header, and every
log line written for that request has the same `requestId`. Search queries and
request bodies are not logged, because they contain customer data.

**Monitoring.** `/api/health/ready` answers 200 when the database and the files
folder work, and 503 otherwise. Point an uptime service at it on the VPS.

## Email ("forgot password")

Off until an email service is set up: the sign-in page then says to ask the
agency admin, as before. To turn it on, fill `SMTP_URL`, `MAIL_FROM` and
`APP_URL` in `.env` (examples in `.env.example`), then
`docker compose up -d`. The API refuses to start if one of the three is
missing once `SMTP_URL` is set.

The provider must have verified the domain of `MAIL_FROM` (its SPF and DKIM
records, added at your domain registrar), or the emails land in spam. To
check: "Forgot password?" on the sign-in page, with your own address.

## Backups

Each backup is a folder `backups/<date>T<time>/` holding the database and the
uploaded files. 14 days are kept. `docker compose ps` shows `backup` as
unhealthy when the newest is older than 26 hours.

```sh
docker compose exec backup sh /scripts/backup.sh now      # one right now
docker compose run --rm restore                           # list them
```

To restore one:

```sh
docker compose stop backend
docker compose run --rm restore 2027-01-31T023000
docker compose up -d
```

The current database is not deleted: it is kept as `elnouzalaa_before_<time>`.
Try a restore from time to time.

**Copy them off the server.** A backup on the same disk is lost with the disk.
Copy `backups/` to another place every day (for example with `rclone` or
`rsync`). They contain passports and are not encrypted: choose a private place
and encrypt the copy (`rclone crypt` does both).

## Moving to the VPS

Needs: a Linux VPS with Docker, at least 2 GB of memory, and a domain.

1. Create an `A` record from the domain to the server's IPv4 address. Do not
   add an `AAAA` (IPv6) record: Docker would show every IPv6 visitor to the API
   as one address, and they would share the sign-in limits.
2. Open ports 22, 80 and 443 only. Docker bypasses `ufw`, so also use the
   provider's firewall. Sign in with SSH keys, not passwords.
3. Clone the repository, then `cd infrastructure && sh setup.sh`. This gives the
   server its own secrets; do not copy the ones from localhost.
4. In `.env` set:
   ```
   SITE_ADDRESS=app.example.com
   BIND_ADDRESS=0.0.0.0
   HTTP_PORT=80
   HTTPS_PORT=443
   ```
5. `docker compose up -d --build`. Caddy gets the HTTPS certificate by itself.
6. Create the platform admin as above, and set up the off-server copy.

### Bringing the data of another installation

Copy one backup folder into the server's `backups/` and restore it. From the
development setup, build such a folder first (repository root, Git Bash):

```sh
mkdir -p infrastructure/backups/2027-01-01T000000
docker exec elnouzalaa_postgres sh -c 'pg_dump -Fc -U "$POSTGRES_USER" "$POSTGRES_DB"' \
  > infrastructure/backups/2027-01-01T000000/database.dump
tar -czf infrastructure/backups/2027-01-01T000000/files.tar.gz -C backend/storage .
```
