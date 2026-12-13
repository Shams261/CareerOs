# Operations and release runbook

## Environments

Development uses `.env` (git-ignored) and a local PostgreSQL (the Homebrew instance, or `docker compose up -d db`); `pnpm google:fake` provides sign-in without a Google client. CI uses a fresh `postgres:17` service with fictional seed data. Production follows the [deployment guide](deployment.md): one Node.js process on Render behind HTTPS, Supabase PostgreSQL 17 over TLS, the secrets in Render's environment and an external scheduler. Variables are listed in the [environment reference](environment.md); controls in [security](security.md).

Every script and the Prisma CLI read `.env`, so a production command needs its `DATABASE_URL` on the same line ([which database a command reaches](backup-restore.md#which-database-a-command-reaches)).

A fresh local install follows the [README](../../README.md). An existing owner runs migrations and restarts the app; never reseed to obtain feature changes. The seed inserts defaults only for a new owner.

## Release checklist

A release is a merge to `main`. Render builds and deploys the merge commit once `main`'s Quality run is green (`autoDeployTrigger: checksPass` in `render.yaml`).

1. **Gate on the branch:** the full gate from [CONTRIBUTING](../../CONTRIBUTING.md#the-gate) passes locally, and for UI work the journeys in WebKit and Firefox too (`pnpm test:e2e:safari`, `pnpm test:e2e:firefox`; Actions → WebKit → Run workflow runs the WebKit ones in CI). Push the branch and wait for its Quality run to be green before merging, so `main` never turns red. Quality runs on pushes to `main`, `feat/**`, `fix/**` and `chore/**`, on pull requests and by hand; a branch with another prefix (such as `docs/**`) gets a run only through a pull request or Actions → Quality → Run workflow.
2. **Backup first:** Actions → Backup → Run workflow, and wait for it to be green. For a migration, follow [Applying a migration to production](backup-restore.md#applying-a-migration-to-production): a verified local backup, then `pnpm db:deploy` with an explicit `DATABASE_URL`, **before** the merge. A migration must be expand-only: the build that is live keeps working once it is applied.
3. **Merge and watch:** `main`'s Quality run turns green and Render deploys. The release is live only when Render's deployment for the merge commit shows `success` (GitHub → the commit's deployments, or Render → Events). Neither green CI nor `/api/health` proves it: while a new deploy fails, the old build keeps serving and reports `schema: current` for its own latest migration (the WI-162 deploys of 2026-12-10, WI-164's handoff, section 7 (in git history since WI-174)). Once it is `success`, `/api/health` reads `"status":"ok"`, `"schema":"current"` and `"jobs":"ok"`.
4. **Smoke-test:** sign-in works; Home, Goal and one non-destructive saved change work; the bell opens.
5. **Read the log** in Render for `[request] failed` or `action failed` lines in the first minutes. A line names a route, an error class and a reference; the owner sees the same reference on the screen.

Never use `db push` against production. `prisma migrate deploy` makes no backup; a destructive schema change needs a separate reviewed data migration and rollback plan.

## Scheduled jobs

| Job              | Endpoint (POST, `Authorization: Bearer $CRON_SECRET`) | Cadence        | Runtime (typical)            | On failure                                                                                                                                                                                                                                                                                                                                                                                                       |
| ---------------- | ----------------------------------------------------- | -------------- | ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Reminders + push | `/api/notifications/process`                          | every minute   | < 1 s; bounded by 100 pushes | 500 and `JobRun.lastError` (error class only) for the `notifications` run. Safe to retry or overlap: inbox rows are unique by key, push attempts are capped at 3. The daily work riding on the same request (below) logs its own failure and never fails the reminders.                                                                                                                                          |
| Calendar sync    | `/api/calendar/sync`                                  | every 5–15 min | seconds; per-owner lease     | Per-owner errors are recorded on the connection and retried with backoff; a busy lease is skipped, not queued. A run where every connection failed is recorded as a failed run (`JobRun.lastError` `SyncFailed`) while the endpoint still answers 200, so a broken connection turns `jobs` stale on `/api/health` after an hour (WI-145). Without Calendar configured it answers `{"skipped":"not_configured"}`. |

The reminder request does, in order (`src/app/api/notifications/process/route.ts`):

1. `processNotifications`: for each owner, under the owner lock, the four reminders with their own switches (Rumi's Plan, Goal and Wrap; Revision) and Jobs' follow-up and interview reminders while Jobs is on ([notifications](notifications-pwa.md)). In the owner's quiet hours every row it makes is in-app only (WI-166).
2. `writeRumiLines`: Rumi's line on one queued study row. Nothing queues one since the study nudges were retired (WI-153; their sender was deleted in WI-163), so it finds none.
3. `deliverPending`: Web Push for fresh, unread, unsent rows. It holds every row but the owner's own reminders during quiet hours, checked again at delivery, and the owner's own while "Yours" is off.
4. The daily work, each in its own `try` (WI-145): the AI provider check (`JobRun` `ai-provider-check`, at most once every 20 hours, only with an OpenRouter key), pruning Rumi's expired "knows" lines, the weekly line-time learning (`learnNudgeTimes`, only for an owner who turned it on), and retention (`JobRun` `retention`, at most once every 20 hours).

**Retention (WI-134).** `dailyRetention` (`src/features/notifications/retention.ts`) prunes system records past their retention: sign-in sessions 30 days after expiry or revocation, read reminders 180 days after they were due (never a job follow-up, never an unread one), and AI usage rows after 400 days. It logs counts only and never touches the owner's own records.

**Callers.** In production (ADR-014) the main caller is [cron-job.org](https://cron-job.org): per-minute schedules, a custom `Authorization` header, a 30 s execution limit and failure emails. The per-minute call also keeps the Render free instance from spinning down, so a silent cron outage shows up as a sleeping app and `jobs: stale`. Any caller without the bearer gets 401. Each run records `lastStartedAt`, `lastSucceededAt` or `lastFailedAt` and `lastError` (class only) and a count summary in `JobRun`.

**Second caller (WI-121; measured in WI-138).** `.github/workflows/scheduler.yml` calls both endpoints on `https://silsila.onrender.com` at minutes 7, 22, 37 and 52 with the same bearer (the repository secret `CRON_SECRET`; without it the run only says so). GitHub does not keep that clock for this repository: its schedules started every 3.5 to 8 hours (2026-10-27 to 2026-11-02), and the Scheduler had no scheduled start at all in its first six hours. So it is a best-effort backstop, not a second clock. Both endpoints are safe to call twice, so the callers never conflict. A real second clock would need another always-on caller holding the secret; that is the owner's choice, since it hands the secret to one more party.

**When a job is stale**, read `JobRun` (read-only):

```sh
psql '<Supabase session-pooler URL>' -c 'SELECT name, "lastStartedAt", "lastSucceededAt", "lastFailedAt", "lastError" FROM "JobRun" ORDER BY name'
```

Then check the scheduler's own log first (401 means a wrong secret, connection errors mean the app or TLS), then Render's log. Settings shows a "Needs attention" row under Data, with each job's last success, only when the database, the session time zone or the schema is wrong; a stale job alone does not show it. Missed minutes are not replayed as pushes (a reminder older than two hours is not pushed), but reminders still appear in the bell once processing resumes.

## Health and monitors

`GET /api/health` is public, rate-limited (120 a minute per address) and never cached. It answers statuses only (`src/server/health.ts`, `src/app/api/health/route.ts`):

| Field             | Values                                    | Meaning                                                                                                                                                            |
| ----------------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `status`          | `ok` (HTTP 200), `degraded` (HTTP 503)    | `ok` only when the database answers, the session is UTC and the schema is current. Render's health check reads this.                                               |
| `database`        | `ok`, `unreachable`                       | One `SHOW TimeZone` and one `_prisma_migrations` read succeeded.                                                                                                   |
| `sessionTimeZone` | `UTC`, `not-utc`, `unknown`               | The application session's zone (every session is pinned to UTC).                                                                                                   |
| `schema`          | `current`, `migration-pending`, `unknown` | `current` means this build's `LATEST_MIGRATION` (now `20261212000000_practice_phase_marks`) is applied. It says nothing about a newer build that failed to deploy. |
| `jobs`            | `ok`, `stale`, `unknown`                  | Scheduled-job freshness; never changes the status code, so the host does not restart a healthy app over a cron outage.                                             |

`jobs` comes from `jobFreshness` (`staleJobs` in `src/lib/job-health.ts`). A job is stale once it has gone three of its intervals without a success: reminders 15 minutes, calendar sync 60 minutes, the AI provider check three days. Reminders must always have run (a new database reads `stale` until the first reminder run); the other two count only once they have run at least once. The field never names a job or a time.

**Uptime workflow (WI-051).** `.github/workflows/uptime.yml` reads `https://usesilsila.me/api/health` at minute 17 of every hour, tries three times 30 seconds apart so a free instance can wake, and fails unless `status` is `ok`, `schema` is `current` and `jobs` is `ok`. A failed run is an email from GitHub. GitHub runs it on a best-effort basis (every 3.5 to 8 hours in practice).

**External monitor (WI-121; set up by the owner on 2026-11-02).** The real watch is Better Stack: an HTTP keyword monitor on `https://usesilsila.me/api/health` with the keyword `"jobs":"ok"`, every few minutes, alerting by email. It catches both an app outage and a stopped scheduler. cron-job.org's own failure emails remain the first signal for the scheduler itself.

## Backups and restoration

See [backup and restore](backup-restore.md) for the schedule, the migration checklist, recovery and the recovery drill. Supabase Free keeps no provider backups. The Backup workflow dumps, verifies and encrypts production every day (WI-121), so up to a day of writes can be lost (the recovery point). `pnpm db:backup` from the workstation (libpq's `pg_dump` 18 on the path) is for the copy before a migration. How long a recovery takes is measured by the drill (`scripts/restore-drill.sh`). Restores always go into a new scratch database, never over a live one. Do not commit backups.

## Roadmap material import (WI-012)

The five roadmaps (Backend engineering, System design, Technical mastery, DSA patterns, Behavioural and resume) are built from the owner's study materials, never committed. All steps run from the workstation:

1. **Build the bundle** from the folder that holds the two HTML trackers, `02_TECHNICAL_ROADMAP.md`, `LearningMaterialsPDF/DSA-PATTERN_BOOK.pdf` and the behavioural handbook PDF. Needs poppler's `pdftotext` (`brew install poppler`). The Sean Prashad problem list is fetched once from GitHub and cached as `leetcode-patterns.json` beside the sources (`PRASHAD_JSON=<path>` points at a local copy instead).

   ```sh
   pnpm roadmap:bundle "<sources folder>"
   ```

   Writes `roadmap-bundle.json` next to the sources and prints items per roadmap. Review it once by eye (it is plain JSON and may be edited); the bundle holds the owner's rehearsal text, so it stays outside the repository like a backup.

2. **Import** it for the single owner (the importer refuses when the database holds any other number of users):

   ```sh
   DATABASE_URL='<Supabase session-pooler URL>' DATABASE_SSL=no-verify pnpm roadmap:import "<sources folder>/roadmap-bundle.json" --confirm=postgres
   ```

   It writes, so it needs `--confirm=<database name>` (the last part of `DATABASE_URL`, `postgres` on Supabase), like `dsa:reconcile`; it runs under the owner's row lock, so a save in the app meanwhile waits for it (WI-158). Idempotent: keyed by roadmap key, then the title of a curriculum roadmap, item slug, DSA topic name and problem URL. Since WI-158 a re-run never changes what the owner can change: status, completion, "asked in interview", attempts, confidence, notes, an item's links to a problem or a pattern (set when the item is created only), and any text the owner can edit (an item's title, section, kind, priority, estimate, scope, checkpoint, references and link; a roadmap's description, prompt template and scenarios). Such a field takes the bundle's text only while it is empty; the report prints `notes_kept` and "your own text kept". Only an item's order and its source follow the bundle. A roadmap the owner made with the same title is never taken over: the curriculum roadmap is made beside it as "<title> (curriculum)". Items the owner adds by hand have no slug and are never touched. Links must be http or https (`validateBundle`, WI-167). Re-run after editing a source or `scripts/lib/{dsa-curriculum,interview-research}.ts`.

3. **Publish** it as the default curriculum (WI-064, ADR-026, amended by ADR-040):

   ```sh
   DATABASE_URL='<Supabase session-pooler URL>' DATABASE_SSL=no-verify pnpm curriculum:publish "<sources folder>/roadmap-bundle.json"
   ```

   It needs no `--confirm`, so check the URL. Re-running replaces the stored bundle. Since WI-159 nothing is copied at sign-in: Roadmap offers each published roadmap the workspace lacks under "Add a ready roadmap", and Practice offers the DSA curriculum; each is copied alone, under the owner lock. Workspaces keep their copies. Neither the import nor the copy creates a goal.

Before the first import on a workspace that already holds test data, run the reset in [backup and restore](backup-restore.md#reset-the-owners-domain-data).

## The Practical Software Engineering roadmap (WI-148)

The roadmap is defined in code and holds no personal text, so it needs no source folder.

```sh
pnpm pse:bundle                                    # writes output/pse-bundle.json (git-ignored)
DATABASE_URL='<Supabase session-pooler URL>' DATABASE_SSL=no-verify pnpm roadmap:import output/pse-bundle.json --confirm=postgres
```

The import adds the one roadmap (40 items) for the single owner and is safe to repeat: marks, notes, completion and revision dates stay, and a renamed roadmap is found by its key. Take a verified backup first on production. New workspaces are offered it once the default curriculum bundle that includes it is rebuilt and published (`pnpm roadmap:bundle`, `pnpm curriculum:publish`).

## The Practice manifest (WI-147)

`pnpm dsa:reconcile` compares the single owner's problems and DSA roadmap items with the manifest in `src/features/dsa/manifest.ts`. With no flag it only reads and exits 1 when something would block a cutover.

| Command                                              | What it does                                                                                          |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `pnpm dsa:reconcile [--json <file>]`                 | Read only: counts per phase, flagged identities, items without a destination, blockers                |
| `pnpm dsa:reconcile --apply --confirm=<database>`    | Fills phases, technique tags, lesson roles and the roadmap's key where they are empty; safe to repeat |
| `pnpm dsa:reconcile --cutover --confirm=<database>`  | Shows the DSA curriculum in Practice only; refused while anything is unresolved                       |
| `pnpm dsa:reconcile --rollback --confirm=<database>` | Shows it under Roadmap again; nothing else changes                                                    |

Each needs `DATABASE_URL` (and `DATABASE_SSL=no-verify` for Supabase) on the same line. A write needs `--confirm` with the database's own name, and a verified backup first. The order for production, and how to recover, are in the WI-147 handoff, section 12 (it left `docs/` with WI-157; read it with `git show 32b635d:docs/WI-147-HANDOFF.md`). The app picks a change up within three minutes (its snapshots) or at once after any save.

## Legacy timestamp repair

For a database used before WI-005.1 on a non-UTC PostgreSQL server (see the README time storage policy). Never rehearse on the only copy. Every command names the database (`DATABASE_URL='<url>'` on the line).

1. Stop the app. Take a backup and verify it ([commands](backup-restore.md#commands)).
2. `psql '<url>' -c 'SHOW TimeZone'` gives the server default that old sessions used.
3. `pnpm timestamps:audit` (read-only). Record counts, ambiguous rows and samples. `pnpm data:check` is read-only too: it lists test- or UAT-named records by model and id (never their names) and exits 1 until they are cleaned up in the app.
4. `pnpm timestamps:repair --legacy-zone=<zone>` (or `LEGACY_TIMESTAMP_TIMEZONE=<zone>`). A dry run by default: review the counts and integrity output; it is rolled back.
5. `pnpm timestamps:repair --legacy-zone=<zone> --apply --confirm=<database>`. This is transactional and writes a `MaintenanceRecord` ledger row.
6. `pnpm db:deploy` for any pending migrations. Their date conversions now see corrected instants.
7. Start the new app. Check that the audit shows the ledger, Home and Goal times match your routines, DSA attempts and interviews show the expected local times, and the server log has no time warning.
8. If anything is wrong, stop and restore the step-1 backup into a new database. Do not run the repair again: the ledger refuses, and a repeat would shift correct values.

## Google Calendar (WI-006)

- **Configuration:** a Google Cloud OAuth _web application_ client whose authorized redirect URIs include `https://<host>/api/calendar/oauth/callback` (or `GOOGLE_OAUTH_REDIRECT_URI` when set), with the Calendar API enabled. `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and `CALENDAR_TOKEN_ENCRYPTION_KEY` (`openssl rand -base64 32`; Render generates it) live in Render's environment; never commit them. Checklist: [Google production](google-production.md).
- **Scheduler:** `POST /api/calendar/sync` with `Authorization: Bearer $CRON_SECRET` every 5–15 minutes. Overlapping or repeated runs are safe.
- **Push (optional):** set `GOOGLE_CALENDAR_WEBHOOK_BASE_URL` to the public HTTPS origin (`render.yaml` sets it). Channels renew during syncs, so the scheduler must keep running.
- **Key rotation:** changing the key makes stored tokens undecryptable, and the connection shows _Reconnect required_. Rotate by setting the new key, then reconnecting. Keep the old key until then if you want to revoke old tokens.
- **Incidents:** _Reconnect required_ means the token was revoked, permission removed or the key changed; reconnect. A missing calendar means the Silsila calendar was deleted in Google; reconnecting creates a new one. Server logs record `[calendar]` events as ids, codes and counts only.
- **Local development:** without HTTPS, push is off and manual or cron sync is used. Automated browser checks use `tests/support/fake-google-server.ts` through loopback-only endpoint overrides; never a real account.

## Common incidents

| Symptom                                   | First checks                                                                                                       | Safe response                                                                                                                                                                                                                                                                                |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Render deploy `failure`                   | Render's events and log for the commit; `/api/health` from the old build; `prisma migrate status` on production    | Usually a migration not in production: apply it ([checklist](backup-restore.md#applying-a-migration-to-production)), then Render → Manual Deploy → Deploy latest commit, and wait for `success`.                                                                                             |
| Rumi or Quiz me "unavailable" or off      | Settings → Rumi → Monthly AI limit → Change: the block reason and when the provider was checked; OpenRouter status | **Check the provider again** there. If the endpoint left the ZDR list or its price rose, keep AI off and record a new decision in ADR-022 before changing `MODEL`/`ENDPOINT`. To stop AI at once, remove `OPENROUTER_API_KEY` or set `STUDY_AI_ENABLED=false` and redeploy; kept cards stay. |
| Database unavailable                      | Host and port, credentials, TLS, Supabase status (a free project pauses after 7 idle days)                         | Restore connectivity; never reseed or reset a real database.                                                                                                                                                                                                                                 |
| Migration rejects duplicate open sessions | Query open sessions per owner; inspect actual history                                                              | Reconcile with the owner; do not delete sessions to satisfy the index.                                                                                                                                                                                                                       |
| Session already running                   | The running goal on Home, Focus                                                                                    | Stop or finish that session before starting another.                                                                                                                                                                                                                                         |
| Routine generation DST error              | Local date and time, and the zone                                                                                  | A routine time in the spring-forward gap is left out of that one day; add a goal for that day by hand if needed. Generation is safe to retry.                                                                                                                                                |
| Preview stale                             | Another tab changed a routine or goals                                                                             | Reload and preview again; never bypass the version checks.                                                                                                                                                                                                                                   |
| Reminders missing                         | The reminder switches in Settings → Reminders, quiet hours, goals planned today, `JobRun` (above), cron auth       | Nothing is sent on a day with nothing planned, and quiet hours keep reminders in the bell. Check the scheduler; push is best-effort ([notifications](notifications-pwa.md)).                                                                                                                 |
| Push not arriving on a device             | Settings → Reminders (device count, last sent); `[notifications] processed` counts; OS focus and battery settings  | On that device: Settings → Reminders → This device → Turn off, then Turn on, and Send a test. iOS needs the Home Screen app.                                                                                                                                                                 |
| Cannot sign in                            | `/login?error=` code; `[auth] sign-in rejected <code>` log                                                         | `not_owner`: wrong account. `owner_mismatch`: fix `OWNER_EMAIL` or the stored email. `rate_limited`: wait a minute. `redirect_uri_mismatch` at Google: fix the client.                                                                                                                       |
| Server exits at start (code 1)            | Log `CareerOS configuration invalid:` then `- NAME: reason` lines                                                  | Fix the named variables; values are never printed.                                                                                                                                                                                                                                           |
| Health `degraded` (503)                   | `/api/health` fields                                                                                               | `database: unreachable`: Supabase status and the URL. `sessionTimeZone: not-utc`: set the database default to UTC. `schema: migration-pending`: apply the migration with an explicit `DATABASE_URL`.                                                                                         |
| Secret leaked                             | Credential scope and exposure                                                                                      | Rotate immediately, contain access, review logs; [SECURITY.md](../../SECURITY.md) lists each secret's steps.                                                                                                                                                                                 |

## Rollback

Stop writes if integrity is at risk. Roll back the app (Render → the previous deploy → Rollback) only if the prior build supports the current schema; with expand-only migrations it does. If not, deploy a forward fix or restore a backup into a new database and explicitly account for writes since that backup. Never run `migrate reset`, delete volumes, or rewrite migration history on production. Escalate unresolved data reconciliation to the owner.

## Measuring a page's queries

Every statement is a cross-region round trip in production (about 80 ms: the app in Ohio, the database in Canada Central), so a page's statement count is its latency. Measure before adding queries to a page (WI-010, WI-061):

1. Turn on statement logging on a local, disposable PostgreSQL (never production): `psql -d <local db> -c "ALTER SYSTEM SET log_statement = 'all'" -c 'SELECT pg_reload_conf()'`. The Homebrew PostgreSQL 16 logs to `/opt/homebrew/var/log/postgresql@16.log`.
2. Point `.env` at a migrated database with example data on that server, then `pnpm build` and `pnpm start` (never `pnpm dev`, which compiles on request). Leave `SNAPSHOT_CACHE` unset so the cache behaves as in production.
3. In another terminal run `pnpm google:fake` (with the commented fake-Google block of `.env.example` in `.env`), sign in at `http://localhost:3000`, and copy the `careeros_session` cookie from the browser.
4. Note the log's size, request one page with `curl -s -o /dev/null -H "Cookie: careeros_session=<value>" http://localhost:3000/today`, and count the `statement:` and `execute` lines added. Request it again for the warm count (snapshots live three minutes; any save clears them).
5. Turn logging off: `psql -d <local db> -c 'ALTER SYSTEM RESET log_statement' -c 'SELECT pg_reload_conf()'`.

Record the counts (cold and warm) in the work item's handoff.

## Rumi against the real model (WI-162)

Nothing in CI talks to the real model; the tests use a fake that picks tools by regular expression. Before each merge of a Rumi change the owner runs `scripts/rumi-eval.ts` with their own key (about 5 US cents a run). It sends about 25 fixed prompts, English and Hinglish, through the app's own chat loop, each in a new conversation, and asserts on the tool calls, the cards, the changes and the shape of the answer, never on its wording. Every change a prompt made is undone and its conversation deleted afterwards.

1. Make a disposable database and migrate it. The script's own header uses a copy of the Jobs fixture database kept on the workstation (`silsila_jobs_tpl_e2e`; no script in the repository creates it): `createdb -T silsila_jobs_tpl_e2e silsila_rumi_eval`, then `DATABASE_URL=postgresql://$(whoami)@localhost:5432/silsila_rumi_eval pnpm db:deploy`. The script refuses any database whose name does not end in `_e2e` or `_eval`.
2. Run it: `DATABASE_URL=postgresql://$(whoami)@localhost:5432/silsila_rumi_eval OPENROUTER_API_KEY=<key> pnpm exec tsx scripts/rumi-eval.ts`. Options: `--only 3,7` runs some prompts; `--reasoning low|medium|high|off` sends OpenRouter's reasoning setting for that run only (the app sends none); `--runs 3` asks each prompt three times and adds each prompt's pass rate; `--model <id>` runs the same prompts on a second model after the pinned one and prints both side by side (the request's model is swapped and its endpoint pin dropped; zero data retention and no data collection stay). Changing the pinned model is the owner's decision.
3. It prints one table per model: prompt, expected, what happened, pass or fail, seconds, input, cached and output tokens, the output ceiling, how each call ended (`stop`, `tool_calls`, `length`), the output tokens spent on hidden reasoning ("?" when the provider does not say), the answer's length, the app's words, the number check (tokens not found in the reads) and whether the card guard sent the answer back; then the pass count and the cost. A change made at once fails as "changed:", a card that was not asked for as "card:". The answers (the fixture's, never the owner's) go to `output/rumi-eval/`, which git ignores. Send the table to the builder.

Against the fake model (no key): start `PORT=4477 pnpm openrouter:fake` and add `OPENROUTER_API_KEY=sk-or-fake-eval-key-0000000000000000 OPENROUTER_API_URL=http://127.0.0.1:4477/api/v1`. That checks the script, not Rumi.

## Evidence still needed

Recorded since WI-008: the live host (Render and Supabase, ADR-014), health and job runs, a daily encrypted backup with a restore check in CI, an external monitor (Better Stack, 2026-11-02), a timed recovery drill of the backup (3 s, 2026-11-02) and push on two devices. Still open: a timed recovery into a new Supabase project with Render repointed (the full recovery time), real-user latency from production, and error tracking.
