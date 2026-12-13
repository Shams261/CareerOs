# Backup, restore and personal database migration

Production is a Supabase free project (ADR-014), which keeps no provider backups and offers no point-in-time recovery. The daily Backup workflow is the off-site copy; `pnpm db:backup` takes a copy from the workstation (always before a migration), and `pnpm db:restore:verify` proves a copy restores without touching any existing database.

## Which database a command reaches

Every script under `scripts/` and the Prisma CLI (`prisma.config.ts`) start with `import 'dotenv/config'`, which reads the local `.env`. A variable already set in the shell wins over `.env`, so a command reaches production only when `DATABASE_URL` is given on its own line.

- **Always give production commands an explicit `DATABASE_URL`**, as a prefix on that one command: `DATABASE_URL='<Supabase session-pooler URL>' DATABASE_SSL=no-verify pnpm db:deploy`. A bare `pnpm db:deploy` migrates the local `.env` database and reports success. That is what happened on 2026-12-10: the WI-162 migration never reached production, and Render's deploys of the three WI-162 merges failed (WI-164's handoff, section 7, in git history since WI-174).
- Do not `export DATABASE_URL=…` for production in a shell you keep using: every later command in that shell goes to production too.
- Quote the URL in single quotes (zsh treats `?` and `&` as special).
- `psql` does not read `.env`; give it the URL as its first argument.
- `DATABASE_SSL=no-verify` matters to the Prisma CLI and the TypeScript scripts. `pg_dump` and `pg_restore` ignore it and use libpq's default `sslmode=prefer`, which uses TLS with Supabase.

## Client tools

A dump must be written and read by PostgreSQL client tools at the server's major version or newer. Production is PostgreSQL 17. On the owner's workstation the Homebrew `postgresql@16` tools come first on the path (`/opt/homebrew/bin/pg_dump` is 16), and they fail:

- `pg_dump` 16 refuses a 17 server ("server version mismatch");
- `pg_restore` 16 cannot read a dump written by a newer `pg_dump`: "unsupported version (1.16) in file header".

So every backup and restore command below is prefixed with libpq's tools (18, `brew install libpq`):

```sh
PATH=/opt/homebrew/opt/libpq/bin:$PATH
```

A dump written by a 17+ client restores only on a 17+ server. Verify it on the repository's Docker PostgreSQL 17, never on the local Homebrew 16:

```sh
open -a Docker                       # Docker Desktop must be running
DB_PORT=5433 docker compose up -d db # PostgreSQL 17 on 127.0.0.1:5433 (compose.yaml)
RESTORE_VERIFY_SERVER_URL=postgresql://careeros:careeros@127.0.0.1:5433/careeros
```

Without `RESTORE_VERIFY_SERVER_URL`, `db:restore:verify` creates its scratch database on the `DATABASE_URL` server, which is the `.env` database (Homebrew 16) unless the shell says otherwise.

## Commands

```sh
# Back up production (writes backups/careeros-<UTC timestamp>.dump, mode 600, and prints its SHA-256)
PATH=/opt/homebrew/opt/libpq/bin:$PATH DATABASE_URL='<Supabase session-pooler URL>' pnpm db:backup

# Prove it restores: a NEW scratch database careeros_restore_verify_<ms> on Docker PostgreSQL 17, checked, then dropped
PATH=/opt/homebrew/opt/libpq/bin:$PATH \
RESTORE_VERIFY_SERVER_URL=postgresql://careeros:careeros@127.0.0.1:5433/careeros \
pnpm db:restore:verify backups/careeros-<timestamp>.dump

# The same, keeping the scratch database for inspection (drop it yourself afterwards)
… pnpm db:restore:verify backups/careeros-<timestamp>.dump --keep
```

- Credentials reach `pg_dump` and `pg_restore` through `PG*` environment variables (`scripts/lib/pg-tools.ts`), never the command line, and are never printed. The output names only the host and the database.
- Only the `public` schema is dumped (`--schema=public --no-owner --no-acl`). Every Silsila table and `_prisma_migrations` live there; Supabase's own schemas (`auth`, `storage`, `vault`, `graphql`) are not Silsila data and would not restore on another server. The dump recreates `public`, so the check drops the new scratch database's empty `public` schema before restoring.
- The check refuses if the scratch name exists or equals the configured database, restores with `--no-owner --no-acl --exit-on-error`, and prints the dump's migrations beside the one this code expects (`latest in dump: …; code expects …`), row counts for the main tables, and the newest `TimeBlock`'s creation time (the age of the recovered data). It fails if no user was restored, and ends with `Restore verified.` Without that line, do not continue.
- `BACKUP_DIR` changes the output directory; `backups/` is git-ignored. A dump holds every personal record: keep copies on encrypted storage you control and never commit one.
- Nothing here restores over a live database. A real recovery is a deliberate operator action (below).

## Applying a migration to production

The checklist for every work item with a migration (WI-168's handoff, section 3, is the latest example). A migration must be expand-only: the build that is live keeps working on the migrated database, because the migration is applied **before** the merge.

1. **Back up** production (the first command above). Note the file name.
2. **Verify** it on Docker PostgreSQL 17 (the second command). Go on only after `Restore verified.`
3. **See what is pending** (read-only):

   ```sh
   DATABASE_URL='<Supabase session-pooler URL>' DATABASE_SSL=no-verify pnpm exec prisma migrate status
   ```

   It must list only the new migration as not applied.

4. **Deploy**, always with the explicit URL:

   ```sh
   DATABASE_URL='<Supabase session-pooler URL>' DATABASE_SSL=no-verify pnpm db:deploy
   ```

   Run `prisma migrate status` again: "Database schema is up to date!"

5. **Merge**, once the branch's Quality run is green ([release checklist](operations.md#release-checklist)). Render deploys the merge commit after `main`'s Quality run passes.
6. **Live means Render's `success`.** A merge is live only when Render's deployment for that commit shows `success` on GitHub (the commit's deployments, or Render → Events). Green CI does not prove it, and neither does `/api/health`: while a new deploy fails, the old build keeps answering, and it reports `schema: current` for its own latest migration.

If Render's deploy fails with a 503 health check, the usual cause is a migration that is not in production: `/api/health` answers 503 (`schema: migration-pending`) until `LATEST_MIGRATION` in `src/server/health.ts` is applied, and Render's health check path is `/api/health`. Apply it (steps 1 to 4), then Render → Manual Deploy → Deploy latest commit, and wait for `success`.

Rollback: migrations are forward-only. Because they are expand-only, Render's rollback to the previous deploy runs on the migrated database.

## Schedule

| When                       | What                                                                                       |
| -------------------------- | ------------------------------------------------------------------------------------------ |
| Daily (automated)          | The Backup workflow: dump, restore check on PostgreSQL 17, encrypted artifact kept 35 days |
| **Before every migration** | `pnpm db:backup`, then `pnpm db:restore:verify <file>` (above); keep the last four copies  |
| Monthly                    | The recovery drill (below): time it and record the duration and the data age               |

Writes since the last Backup run can be lost: up to a day (daily since WI-121; weekly before).

## Daily automated backup (WI-051, daily since WI-121)

`.github/workflows/backup.yml` runs every day at 07:23 UTC (GitHub starts scheduled runs late, often by hours, so check the run list rather than assuming the time), and on demand from Actions → Backup → Run workflow. It:

1. installs the PostgreSQL 17 client and dumps production with `pnpm db:backup` (`DATABASE_URL` from the `BACKUP_DATABASE_URL` secret);
2. proves the dump with `pnpm db:restore:verify` against a scratch `postgres:17` service, and fails unless it prints `Restore verified.`;
3. encrypts the dump with [age](https://age-encryption.org) to the owner's public key, shreds the plain file, and keeps `silsila-backup-<run number>` as an artifact for 35 days.

The repository is public, so anyone signed in to GitHub can download an artifact. That is why only ciphertext is uploaded: the private key never leaves the owner's workstation. A failed run is an email from GitHub to the owner. GitHub pauses scheduled workflows in a public repository after 60 days without activity; a push or Run workflow re-enables them.

**One-time setup (the owner; never in chat or in the repository):**

1. Install age: `brew install age`.
2. Make a key pair: `mkdir -p ~/.config/silsila && age-keygen -o ~/.config/silsila/backup-key.txt`. It prints `Public key: age1…`. Keep the key file, and a copy in a password manager: without it no backup can be opened.
3. GitHub → the repository → Settings → Secrets and variables → Actions, two repository secrets:
   - `BACKUP_DATABASE_URL`: the Supabase session-pooler URL;
   - `BACKUP_AGE_RECIPIENT`: the `age1…` public key.
4. Run Actions → Backup → Run workflow once and check it is green.

If the database password changes, update `BACKUP_DATABASE_URL` too.

**Opening a backup:**

1. Download the artifact zip from the run and unzip it.
2. Decrypt: `age --decrypt -i ~/.config/silsila/backup-key.txt -o careeros.dump careeros-<timestamp>.dump.age`.
3. Verify it: `PATH=/opt/homebrew/opt/libpq/bin:$PATH RESTORE_VERIFY_SERVER_URL=postgresql://careeros:careeros@127.0.0.1:5433/careeros pnpm db:restore:verify careeros.dump`.

**The recovery drill (WI-138, the owner, monthly):** `scripts/restore-drill.sh` downloads the newest green Backup artifact (`gh`, signed in), decrypts it with the owner's key (`KEY`, default `~/.config/silsila/backup-key.txt`) and restores it into a scratch database that `db:restore:verify` checks and drops. It prints how long each part took and removes the plain dump on exit. Production is never touched.

```sh
PATH=/opt/homebrew/opt/libpq/bin:$PATH \
RESTORE_VERIFY_SERVER_URL=postgresql://careeros:careeros@127.0.0.1:5433/careeros \
bash scripts/restore-drill.sh
```

| Date       | Total                                                   | Data age                                                                                                                                                                                  | Notes                                                                                                                                                                    |
| ---------- | ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 2026-11-02 | 3 s (download 2 s, decrypt 0 s, restore and verify 1 s) | Backup run 41523516166 of 2026-11-02 20:54 UTC (the manual backup before WI-140's migration, so its latest migration is `20261106000000_owner_ai_limit`); newest block created 2026-10-29 | First drill, by the owner (WI-145). The database is small (1 owner, 12 days, 20 blocks), so this is a floor; a new Supabase project and repointing Render are not timed. |

A real recovery also needs a new database and Render pointed at it (below); the drill does not time that part, so note it the first time it is done.

## Recovering from a bad state

1. Stop the scheduler (pause both cron-job.org jobs) and keep writes out (do not use the app).
2. Restore the chosen dump into a **new** database, never over the live one. The dump recreates the `public` schema, so the target's empty `public` schema must be dropped first, as `db:restore:verify` does. Use libpq's `pg_restore` (18) and a PostgreSQL 17 server: `pg_restore --no-owner --no-acl --exit-on-error --dbname '<new database URL>' <file>`. A restore into a new Supabase project has not been rehearsed: write down what it took the first time.
3. Check it: the `db:restore:verify` output for the same file, and a few known records.
4. Point Render's `DATABASE_URL` (and the `BACKUP_DATABASE_URL` secret) at the recovered database, redeploy, wait for Render's `success`, and run the [smoke test](deployment.md#6-smoke-test). Keep the damaged database until nothing else is needed from it.
5. Writes made after the backup are lost unless recovered separately; decide that explicitly.

## Reset the owner's domain data

For the one-time clean-out of a workspace that holds only acceptance-test data, before real use (WI-012). `scripts/reset-owner-data.sql` deletes, in one transaction, every record the owner authored (plans, goals, sessions, check-ins, routines, practice problems and attempts, learning subjects and topics, applications and rounds, roadmaps, notes, reviews, reminders, sync conflicts) and the shared DSA topic list. It keeps the `User` row, sign-in sessions, notification preferences, push devices, the Google Calendar connection and watch channel, job runs, maintenance records and the migration history. It refuses to run unless the database holds exactly one `User`. `scripts/fresh-start.sql` (below) is the narrower reset that keeps the curriculum.

1. **Back up and verify** ([commands](#commands)). Do not continue without `Restore verified.`
2. **Clear Google first.** Goal → Routines: remove the test routine, and remove any remaining test goals; then Settings → Google Calendar → Sync now, so the dedicated Google calendar loses their events through sync. The script deletes blocks without talking to Google.
3. **Run the script:**

   ```sh
   psql '<Supabase session-pooler URL>' -v ON_ERROR_STOP=1 -f scripts/reset-owner-data.sql
   ```

   It prints a count per table; every domain table must read 0 and the kept tables keep their rows. Any error rolls the whole transaction back.

4. **Check the app:** Home opens as a new workspace; `/api/health` reads `ok`; you are still signed in.
5. Continue with the roadmap import in [operations](operations.md#roadmap-material-import-wi-012).

## Fresh start, keeping the curriculum (WI-045)

For a workspace that holds only test and acceptance data but already has the imported roadmaps and practice problems. `scripts/fresh-start.sql` deletes, in one transaction:

- everything the owner did: routines, plans, goals and their blocks, sessions, check-ins, reviews, this week's goals and their units, notes to self, inbox reminders, sync conflicts;
- applications with their rounds, prep items, activity and prep docs;
- practice attempts and patterns marked complete, learning activity, revision cards;
- Rumi's conversations, "Rumi knows" lines and the stored answers of the retired "Rumi noticed";
- every roadmap, item, problem, topic and Target named as test data (the `isTestNamed` rule, mirrored in SQL and checked against it in `tests/fresh-start-script.test.ts`).

It resets the rest of the curriculum to zero (items Not started with no revision, "asked" or note; problems unattempted; learning topics at zero mastery) and clears the pattern and phase in study. Imported scope, "done when", references and slugs stay, so a later `roadmap:import` still matches.

It keeps the `User` row and sessions, push devices, notification preferences, quiet hours and AI settings, the AI cost ledger (the monthly limit keeps counting), the Google Calendar connection, job runs, maintenance records and the migration history. It refuses unless the database holds exactly one `User`, and running it twice is harmless.

1. **Back up and verify** ([commands](#commands)). Do not continue without `Restore verified.`
2. **Clear Google first.** Goal → Routines: turn the test routine off and confirm the preview (its future goals are cancelled), then Settings → Google Calendar → Sync now. Past test events stay in the dedicated Silsila calendar; delete them there if you like. The script never talks to Google.
3. **Run the script:**

   ```sh
   psql '<Supabase session-pooler URL>' -v ON_ERROR_STOP=1 -f scripts/fresh-start.sql
   ```

   The last table must read 0 for routines, blocks, sessions, applications, attempts, conversations, roadmap items done and test-named left, and show the roadmaps, items and problems kept.

4. **Check:** `DATABASE_URL='<Supabase session-pooler URL>' DATABASE_SSL=no-verify pnpm data:check` reports nothing (read-only; exit 1 while test-named records remain); Home opens empty.

## Migrating an existing personal database

The one-time upgrade of a database created before WI-008 (possibly before WI-005.1, the UTC rule). Production has been on the current path since 2026-10-20; for a new migration use [Applying a migration to production](#applying-a-migration-to-production). **Nothing here runs automatically, and no automated test touched such a database.** Do it in a quiet window; it takes a few minutes. Every command names its database explicitly (`<personal url>`).

1. **Stop** the app and any scheduler that points at the database.
2. **Back up**: `PATH=/opt/homebrew/opt/libpq/bin:$PATH DATABASE_URL='<personal url>' pnpm db:backup`.
3. **Verify the backup**: `PATH=/opt/homebrew/opt/libpq/bin:$PATH RESTORE_VERIFY_SERVER_URL=postgresql://careeros:careeros@127.0.0.1:5433/careeros pnpm db:restore:verify <file>`. Do not continue unless it prints `Restore verified.`
4. **Server time zone**: `psql '<personal url>' -c 'SHOW TimeZone'`. Note the result.
5. **Audit**: `DATABASE_URL='<personal url>' pnpm timestamps:audit` (read-only). If the server zone is not UTC and the app wrote data there before WI-005.1, continue with 6; otherwise go to 8.
6. **Dry run**: `DATABASE_URL='<personal url>' pnpm timestamps:repair --legacy-zone=<zone from step 4>` (or `LEGACY_TIMESTAMP_TIMEZONE=<zone>`). Review the counts and integrity output; it is rolled back, nothing is written.
7. **Apply** (only if the dry run looks right): `DATABASE_URL='<personal url>' pnpm timestamps:repair --legacy-zone=<zone> --apply --confirm=<database name>`.
8. **Migrate**: `DATABASE_URL='<personal url>' pnpm db:deploy` (add `DATABASE_SSL=no-verify` for a managed provider).
9. **Owner email**: `psql '<personal url>' -c 'SELECT id, email FROM "User"'`. The stored email must be the Google account you sign in with. If it is not (for example a seed owner), either set `OWNER_EMAIL` to the stored address when it is your Google address, or update the row: `UPDATE "User" SET email = '<google email>' WHERE id = '<id>'`. Sign-in refuses to create a second, empty workspace (`owner_mismatch`) rather than guessing.
10. **Configure**: remove `APP_PASSWORD`; add `APP_BASE_URL`, `AUTH_SECRET`, the Google client and the optional VAPID keys ([environment reference](environment.md)).
11. **Start and verify**: `/api/health` reads `ok`, `UTC`, `current`; sign in; Home shows your goals at the expected local times; a past session, a DSA attempt and an interview show the expected times; the server log has no time warning.
12. If anything is wrong: stop, and restore the step-2 backup into a new database (above). Do not run the repair a second time.

The upgrade migration `20260928090000_production_launch` only adds tables and columns. It marks existing reminders as already attempted (`pushAttempts = 3`) so that no backlog is pushed to a newly enabled device.
