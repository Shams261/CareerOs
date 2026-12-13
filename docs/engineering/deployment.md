# Deployment guide (personal production)

One recommended path. Other hosts work if they meet the same four requirements.

| Piece     | Recommendation                                                                                                          | Why                                                                                                                                                    |
| --------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| App       | **One long-running Node.js 24 process** (`pnpm start`) on a small VM or a PaaS "web service" (not serverless functions) | `after()` background syncs, the in-process rate limiter and the connection pool all assume a persistent process. One instance is plenty for one owner. |
| Database  | **Managed PostgreSQL 17** with TLS, automated daily backups and point-in-time recovery, in the same region              | Durability belongs to the provider; `pnpm db:backup` adds an independent copy you control.                                                             |
| HTTPS     | The platform's TLS termination, or Caddy/nginx with automatic certificates in front of `127.0.0.1:3000`                 | Required: `Secure` cookies, HSTS, Web Push and Google OAuth all need HTTPS. The proxy must set `X-Forwarded-For`.                                      |
| Scheduler | The host's cron (or the platform's cron jobs) calling two `curl` commands                                               | Reminders and Calendar sync need a clock outside the browser. See the [cron table](operations.md#scheduled-jobs).                                      |

## Local rehearsal with Docker

Install Docker Desktop (free for personal use). Then, from the repository:

```sh
cp .env.docker.example .env.docker      # set AUTH_SECRET (openssl rand -base64 32) and CRON_SECRET
DB_PORT=5433 docker compose --profile app up --build   # Postgres 17 + the production image
docker compose --profile app exec app pnpm db:deploy   # migrate the container database (compose sets its DATABASE_URL)
curl -s http://127.0.0.1:3000/api/health                # {"status":"ok","database":"ok","sessionTimeZone":"UTC","schema":"current","jobs":"stale"}
curl -sI http://127.0.0.1:3000/today | head -3          # 307 to /login?next=%2Ftoday with security headers
curl -s -o /dev/null -w '%{http_code}\n' -X POST http://127.0.0.1:3000/api/notifications/process   # 401
docker compose --profile app down                       # keeps the careeros_data volume
```

`DB_PORT=5433` avoids a local PostgreSQL on 5432 (`compose.yaml`). `jobs` reads `stale` on a new database until the reminder job has run once; a `POST` to `/api/notifications/process` with `Authorization: Bearer <the CRON_SECRET in .env.docker>` turns it `ok`. Sign-in cannot complete in the rehearsal (no Google client); it checks configuration, migrations, headers, redirects and the cron gate. To see fail-fast validation, build the image and run it without variables: `docker build -t silsila . && docker run --rm -e NODE_ENV=production silsila` exits with code 1 and names the missing variables (CI's `image` job checks the same).

## Chosen path: Render free web service + Supabase free PostgreSQL (ADR-014)

Decision record: [ADR-014](../architecture/decisions.md#adr-014--render-and-supabase-free-tiers-while-the-heroku-credit-is-pending). The app runs as a **Render free web service** built from the repository `Dockerfile` ([`render.yaml`](../../render.yaml) declares it), and the database is a **Supabase free project** (PostgreSQL 17, 500 MB) reached through Supabase's IPv4 **session pooler**. Cost is $0 and no card is needed. Free instances have no shell, so migrations and backups run from a workstation against the Supabase URL. The per-minute reminder job is the inbound traffic that keeps the free instance from spinning down. Commands marked _(owner)_ need your accounts.

### Prerequisites

- The [local rehearsal](#local-rehearsal-with-docker) above has passed on the commit you deploy.
- `pg_dump` 17 or newer for backups: `brew install libpq` and use `/opt/homebrew/opt/libpq/bin/pg_dump` (the Homebrew `postgresql@16` client cannot dump a 17 server).

### 1. Supabase project _(owner)_

1. Sign in at [supabase.com](https://supabase.com) with GitHub, create an organisation on the Free plan, then **New project**: name `silsila`, region **Canada (Central)**, a strong database password saved in your password manager (it is part of the connection URL).
2. Project → **Connect** → choose **Session pooler** (not Direct, not Transaction): the URI looks like `postgresql://postgres.<ref>:<password>@<region pooler host>.pooler.supabase.com:5432/postgres`. Direct connections are IPv6-only and Render has no outbound IPv6; the transaction pooler (port 6543) breaks prepared statements and Prisma migrations.
3. From the repository, migrate and verify the empty database. TLS is required by Supabase, and its pooler certificate is not in the system store. Give the URL on each command, never through `export` in a shell you keep using: every script and the Prisma CLI otherwise read the local `.env` ([which database a command reaches](backup-restore.md#which-database-a-command-reaches)).

```sh
DATABASE_URL='<Supabase session-pooler URL>' DATABASE_SSL=no-verify pnpm db:deploy
psql '<Supabase session-pooler URL>?sslmode=require' -c 'SHOW TimeZone'   # expect UTC
```

To verify certificates instead, download the CA from Project settings → Database → SSL, store it outside the repository, and use `DATABASE_SSL=verify-full DATABASE_SSL_CA=/path/to/prod-ca-2021.crt`.

### 2. Render service _(owner)_

1. Sign in at [render.com](https://render.com) with GitHub and allow access to `Shams261/CareerOs`.
2. **Blueprints → New Blueprint Instance**, pick the repository and branch `main`. Render reads `render.yaml`, generates `CRON_SECRET`, `AUTH_SECRET` and `CALENDAR_TOKEN_ENCRYPTION_KEY`, and asks for the `sync: false` values: `DATABASE_URL` (the session-pooler URI above), `OWNER_EMAIL` (your Google account), `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` ([Google production checklist](google-production.md)), and the three VAPID values (`pnpm exec web-push generate-vapid-keys`; `VAPID_SUBJECT=mailto:<you>`). Leave the VAPID trio empty to start without push.
3. Apply. The first Docker build takes several minutes. The service URL is `https://silsila.onrender.com` (or with a suffix if the name is taken; `APP_BASE_URL` stays the custom domain).
4. Logs must show no configuration warning and no time-zone error. Then run the [smoke test](#6-smoke-test) against the `onrender.com` URL; sign-in works only once the custom domain and Google redirect URIs are in place.

### 3. Domain and TLS _(owner)_

Service → **Settings → Custom Domains**: add `usesilsila.me` and `www.usesilsila.me`. At Namecheap → Advanced DNS: an **A** record, host `@`, value `216.24.57.1`, and a **CNAME**, host `www`, value `silsila.onrender.com` (TTL automatic, no other A/CNAME for those hosts). Render verifies the records and issues certificates automatically; `www` redirects to the root. Then in the Google Cloud console add `https://usesilsila.me/api/auth/callback` and `https://usesilsila.me/api/calendar/oauth/callback` as redirect URIs and repeat the smoke test on the custom domain.

### 4. Scheduler _(owner)_

[cron-job.org](https://cron-job.org) (free, per-minute, custom headers): two jobs per the [cron table](operations.md#scheduled-jobs), method `POST`, header `Authorization: Bearer <CRON_SECRET from the Render environment>`, timeout 30 s, failure notifications on. Within a few minutes `/api/health` must read `"jobs":"ok"`. Expect the first call after a spin-down to take about a minute; the cron keeps the instance awake afterwards. Put the same secret in the repository secret `CRON_SECRET` for the backup caller (`.github/workflows/scheduler.yml`).

### 5. Backups and updates _(owner)_

Supabase Free has no automated backups. The Backup workflow dumps, verifies and encrypts production daily ([backup and restore](backup-restore.md#daily-automated-backup-wi-051-daily-since-wi-121)). Before every migration, take and verify a copy from the workstation with libpq's tools and the Docker PostgreSQL 17 ([client tools](backup-restore.md#client-tools)):

```sh
PATH=/opt/homebrew/opt/libpq/bin:$PATH DATABASE_URL='<Supabase session-pooler URL>' pnpm db:backup
DB_PORT=5433 docker compose up -d db
PATH=/opt/homebrew/opt/libpq/bin:$PATH \
RESTORE_VERIFY_SERVER_URL=postgresql://careeros:careeros@127.0.0.1:5433/careeros \
pnpm db:restore:verify backups/careeros-<timestamp>.dump   # go on only after "Restore verified."
```

Updating is a merge to `main`: Render deploys the merge commit after its Quality run passes (`autoDeployTrigger: checksPass`). A release with a migration has it applied to production **before** the merge, with an explicit URL (`DATABASE_URL='<Supabase session-pooler URL>' DATABASE_SSL=no-verify pnpm db:deploy`; the [checklist](backup-restore.md#applying-a-migration-to-production)): `/api/health` answers 503 until the new build's migration is applied, and Render's health check is `/api/health`, so a build that starts first fails its deploy. A release is live only when Render's deployment for its commit shows `success` ([release checklist](operations.md#release-checklist)). Rollback: Render → Deploys → previous deploy → Rollback; migrations are forward-only and expand-only, so the previous build runs on the migrated database.

### 6. Limits to know

750 free instance hours per workspace per month (a month of one always-on service is 744). 512 MB RAM and a fractional CPU: pages render in hundreds of milliseconds, not tens. Supabase pauses a free project after 7 days without activity (the cron prevents this) and the session pooler caps clients at the project's pool size (default 15; the app uses 5).

## Heroku (retired)

The Heroku container path of ADR-013 was retired on 2026-11-02 (WI-120, ADR-014 addendum) and `heroku.yml` removed; the steps are in the archive tag ([HISTORY](../HISTORY.md)).

## Any other host

The steps for a host other than Render. The same `Dockerfile` runs on any host that sets `PORT` and meets the requirements at the top of this page.

### 1. Prepare secrets

Generate each once and store it in the host's secret manager ([environment reference](environment.md)):

```sh
openssl rand -base64 36   # CRON_SECRET
openssl rand -base64 32   # AUTH_SECRET
openssl rand -base64 32   # CALENDAR_TOKEN_ENCRYPTION_KEY (optional, enables Calendar)
pnpm exec web-push generate-vapid-keys   # VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY (optional, enables push)
```

Set `APP_BASE_URL=https://<your-host>`, `OWNER_EMAIL`, `DATABASE_URL`, `DATABASE_SSL` (`no-verify` or `verify-full` for managed PostgreSQL), `DATABASE_POOL_MAX=5`, `VAPID_SUBJECT=mailto:<you>`, and the Google client from the [Google production checklist](google-production.md). Do not set any `GOOGLE_OAUTH_*_URL` override in production.

### 2. Database

Create the database and an application role with ownership of its schema. If the provider puts a **transaction-mode pooler** in front of PostgreSQL, it may drop the `TimeZone=UTC` startup option; run `ALTER DATABASE <name> SET TimeZone = 'UTC'` (safe for a new database). The start-up check refuses to run if the session is not UTC. Use a direct (non-pooled) URL for migrations if the provider recommends it.

### 3. Build and migrate

```sh
pnpm install --frozen-lockfile
pnpm build                 # generates the Prisma client; does not need the database
DATABASE_URL='<production URL>' pnpm db:backup   # skip only for a brand-new empty database; needs pg_dump at the server's major version or newer
DATABASE_URL='<production URL>' pnpm db:deploy   # applies checked-in migrations; never `db push`
```

Add `DATABASE_SSL=no-verify` (or `verify-full`) for a managed provider. Without `DATABASE_URL` on the line, both commands use the local `.env` database.

Do **not** run `pnpm db:seed` against a real personal database; the owner row is created on first sign-in. For an existing personal database follow the [personal database migration checklist](backup-restore.md#migrating-an-existing-personal-database) instead.

### 4. Run

Start `pnpm start` under the platform's process manager (or a systemd unit with `Restart=always`) listening on `PORT` (default 3000) behind HTTPS. On start the server validates configuration (and exits on problems in production), confirms the UTC session, and logs a single warning if anything needs attention.

### 5. Scheduler

```sh
* * * * *    curl -fsS -m 50 -X POST -H "Authorization: Bearer $CRON_SECRET" https://<host>/api/notifications/process
*/10 * * * * curl -fsS -m 120 -X POST -H "Authorization: Bearer $CRON_SECRET" https://<host>/api/calendar/sync
```

Keep `CRON_SECRET` in the cron environment or a root-only file, not in the crontab line itself when the host shares crontabs. `/api/health` reads `"jobs":"ok"` once the reminder job has run; [operations](operations.md#scheduled-jobs) shows how to read each job's last success.

### 6. Smoke test

1. `curl https://<host>/api/health` → `{"status":"ok","database":"ok","sessionTimeZone":"UTC","schema":"current","jobs":"ok"}` (`jobs` is `stale` until the reminder job has run once).
2. `curl -I https://<host>/today` → `307` to `/login?next=%2Ftoday`, with `strict-transport-security` and `content-security-policy` headers.
3. `curl -X POST https://<host>/api/notifications/process` without the bearer → `401`.
4. Sign in with the owner account; sign in with any other Google account → refused ("Silsila is in early access and not open to new accounts yet.").
5. Follow the [onboarding checklist](../product/onboarding.md).

### Updating

Back up and verify, apply any migration (`pnpm db:deploy` with the explicit URL), deploy the new build, then run the smoke test. Migrations are forward-only and expand-only, so the running build keeps working while they are applied; see [rollback](operations.md#rollback).

## Not recommended

Serverless/edge functions (no persistent process for `after()` or the rate limiter, pool exhaustion; do not assume compatibility unless the architecture is deliberately changed and verified), several app instances (per-instance rate limits, duplicate background syncs; the leases keep data safe but waste work), plain HTTP on the internet, and sharing the database with other applications.

> **A migration and the deploy, in order (learned on WI-094, 2026-10-31, and again on WI-162, 2026-12-10).** `/api/health` answers 503 while `LATEST_MIGRATION` is not applied, and Render's health check is `/api/health`, so a build that starts before the migration is applied fails its deploy, and the previous build keeps serving and keeps answering `ok`. Apply the migration from the workstation (backup, restore check, `pnpm db:deploy` with an explicit `DATABASE_URL`) **before** merging to `main`. A bare `pnpm db:deploy` migrates the local `.env` database instead; that is why WI-162's three deploys failed (WI-164's handoff, section 7, in git history since WI-174). If a deploy did fail that way, apply the migration and use Render → Manual Deploy → Deploy latest commit, then wait for `success`.
