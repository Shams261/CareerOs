# Architecture decision records

All records below describe accepted implementation decisions as of WI-002. Add a superseding ADR when changing an invariant; include alternatives, migration effects and evidence in the PR.

## ADR-001 — Modular monolith and PostgreSQL ownership

**Context:** One owner needs durable personal execution data with a small operational footprint.

**Decision:** Use one Next.js application and PostgreSQL through Prisma. Keep pure domain rules, transaction services and UI boundaries separate. Use Server Components by default and Server Actions for mutations.

**Alternatives considered:** Browser-only storage cannot meet durability; microservices and distributed queues have no demonstrated need.

**Consequences:** Simple deployment and transactions; database availability is required. Horizontal app scaling still needs connection budgeting and load evidence. The existing model is not ready for multiple tenants merely because records contain user IDs.

## ADR-002 — Templates, snapshots and actual work are separate

**Context:** Changing a routine must not destroy manually adjusted days or measured effort.

**Decision:** Weekly templates generate dated snapshots. Preserve original occurrence identity across moves; mark overrides; retain cancellation rows. Actual sessions store their own timestamps and derive duration. Future propagation is previewed and version-checked.

**Alternatives considered:** Live-rendering every day from the current template would rewrite history. Copying planned duration into actual work would invent measurements.

**Consequences:** More explicit user actions and metadata, but predictable history. Ungenerated historical days use the current template; effective-date schedule versioning is future work.

## ADR-003 — Local calendar dates, UTC execution instants

**Context:** Toronto DST and overnight work must not depend on the server's timezone.

**Decision:** Store calendar dates as SQL dates, instants as `timestamptz`, and weekly clock times as validated local HH:mm. Reject nonexistent local times. Select the earlier Toronto occurrence during fall-back.

**Alternatives considered:** Fixed UTC offsets break DST; silently shifting a nonexistent time changes the user's plan.

**Consequences:** 23/25-hour days work, but selecting the second repeated hour needs future UI. Show the timezone at entry points and preserve existing instants if profile preferences later change.

**Amendment (2026-11-02, WI-145): repeated times on the spring-forward day.** The rule stands: a time that does not exist is never shifted into a plan. Before this amendment, generation and the reminder run converted repeated times with the refusing `localInstant`, so one routine or reminder time inside the gap (02:00–03:00 in Toronto, next on 2027-03-14) threw and stopped that week's generation and every reminder of that run. Now `routineOccurrence` leaves such a routine out of that one day (`wallTimeExists`), and thresholds (when a reminder or nudge is due, a day's midnight bounds, a close-day stop time) use `repeatedInstant`, which counts a time in the gap as reached when the clock jumps past it. A time typed for one day still goes through `localInstant` and is refused with a message.

## ADR-004 — Transaction locks and durable inbox scheduling

**Context:** Multiple tabs and cron requests can race.

**Decision:** Serialize execution/schedule/notification mutations using a user-row transaction lock. Enforce a single running session with a partial unique index. Deduplicate notification records with unique occurrence keys. Use an external authenticated cron caller.

**Alternatives considered:** Browser timers do not run reliably when closed; process-local locks cannot coordinate multiple app instances.

**Consequences:** Correct single-owner coordination without a new service. Long propagation can hold the lock, so measure before increasing the planning horizon. Inbox deduplication is not an exactly-once Web Push protocol. Full push delivery needs subscriptions, an outbox and retry policy.

## ADR-005 — Minimal private access gate, with explicit growth limits

**Status:** Superseded by [ADR-012](#adr-012--single-owner-google-sign-in-server-sessions-and-web-push-wi-008) (WI-008). Kept for history.

**Context:** The initial deployment is a private single-owner workspace.

**Decision:** Use configured owner Basic Auth plus a separate cron bearer secret, exclusively behind HTTPS in production. Keep credentials server-side and scope mutations to the owner.

**Consequences:** No account onboarding, sessions, MFA, per-user audit trail or tenant boundaries. A public multi-user product requires an authentication/security design and migration before launch. The gate is not a claim of completed security assurance.

## ADR-006 — Append-only DSA attempts and local revision dates (WI-003)

**Context:** Overwriting confidence loses learning history; timestamp-based due queries can miss a user's calendar boundary. Existing WI-001 data includes summary-only attempts.

**Decision:** Add DsaAttempt history and a bounded revisionStage summary. Under the existing owner-row lock, validate ownership/confidence, deduplicate by `(userId, requestId)`, insert an attempt and update its problem atomically. Only an active owned DSA session is linked. Use PostgreSQL DATE for revisions and owner-local day labels for comparisons; convert legacy instants with the owner's timezone in a new migration. Preserve legacy counts, confidence and last-attempt timestamps without fabricating history. Red/Yellow reset progression; Green intervals are 7/14/30 capped at 30. Manual dates carry a boolean marker until the next attempt.

**Alternatives considered:** Deriving everything from history cannot faithfully reconstruct legacy attempts. Event sourcing and generic learning engines exceed WI-003. UTC-day due comparisons conflict with local scheduling.

**Consequences:** The current-topic reference on User structurally permits at most one current topic. Existing shared DsaTopic catalog and status enum remain; PAUSED is added, NEEDS_REVISION is displayed as Revising. Topic tenancy must be redesigned for multiple real owners. App writes preserve history, but privileged database maintenance can still change it. Dates survive timezone changes as calendar labels; attempt timestamps remain instants. Rollback across the date-column conversion requires schema compatibility review, not simply checking out the old tag.

## ADR-007 — Concept mastery is distinct from DSA confidence (WI-004)

**Context:** Understanding a technical topic does not demonstrate later recall, practical application or interview explanation. WI-001 already stores LearningTopic trees and Resource links.

**Decision:** Reuse LearningTopic/Resource; add owner-scoped LearningSubject and append-only LearningActivity. Reuse LearningStatus (`NEEDS_REVISION` is displayed as “Needs review”), owner-row locks, request IDs and SQL calendar dates. A subject has an independent lifecycle; multiple subjects may be active, with one primary focus. New hierarchy edits allow only a parent and one child level within the same subject.

Mastery uses four integer dimensions: understanding, recall, application and interview. Zero is unassessed; 1 weak, 2 partial, 3 strong. Omitted fields preserve previous ratings; explicit zero clears one. All four strong means Interview Ready. Any weak rating, or partial recall/application/interview, means Needs Review. Otherwise the topic is Learning. This intentionally avoids asserting interview readiness from incomplete evidence. Pause/completion exclude a topic; a later assessment can regress active readiness.

Assessment scheduling is Learning +2 days, Needs Review +3, newly Interview Ready +14. An already-ready topic with a fresh strong recall/application/interview rating gets +30; re-rating understanding alone gets +14. Notes never change ratings/dates. Unassessed activities start a new topic with +2, but do not postpone an existing review. A manual date lasts until the next assessment. Queues group overdue/today/upcoming, then Needs Review/Learning/Interview Ready, then oldest date and stable ID.

**Migration:** `20260924190000_technical_learning` assigns existing topics to one “Imported learning” subject per owner. It preserves IDs, hierarchy, statuses, timestamps, notes, goal links and resources; it creates no assessments or inferred mastery. Legacy readiness is displayed as legacy until reassessed. Existing subject-like topics are not silently reinterpreted. No prior migration changes.

**Consequences:** Four scores remain visible and understandable; no weighted knowledge percentage, flashcards or question-bank entities. Notes hold interview prompts. TimeBlocks determine when; activities determine learning evidence; optional ActualSession links provide timing context without altering timers. Status transitions are captured in activities for accurate weekly counts. Lifecycle edits themselves are not a general audit log. Existing deep legacy trees remain preserved; new/reparented structures obey the two-level limit.

## ADR-008 — Job pipeline timeline, rounds and action ownership (WI-005)

**Context:** WI-001 stored one JobApplication row with a current stage, next-action instant and a single interview instant; the jobs page was read-only. The job search needs visible stage history, multiple interview rounds, preparation and a clear distinction between work I owe and waiting on a company.

**Decision:** Reuse `JobApplication`, `JobStage` and the `JOB_FOLLOW_UP`/`INTERVIEW` notification types. Add one append-only `JobActivity` timeline that also carries stage history (`fromStage`/`toStage`, with a check that a stage change really changes stage), `InterviewRound` (instant + original IANA zone, practical type/status enums) and `InterviewPrepItem` (PREP/GAP kinds, at most one reference to a LearningTopic, DsaProblem or DsaTopic). `actionOwner` (ME/COMPANY/NONE) models responsibility. Applied and next-action dates become SQL DATEs per ADR-003. Writes use the owner-row lock; history and summary change together; request IDs make retries idempotent. Duplicate company + role + URL entries require confirmation instead of being blocked.

Attention is derived, not stored: overdue follow-up, result needed, interview before end of tomorrow, due today, undated own action. Waiting duration never changes stage. Reminders: one per application per planned follow-up date; interview reminders at about 24 hours and inside a configurable short window, keyed by round + start instant + window.

**Alternatives rejected:** separate stage-history and event tables (duplicate facts); a RESCHEDULED status (a moved interview is still scheduled; history lives in the timeline); copying learning/DSA data into prep (duplicates the learning engine); drag-and-drop Kanban (grouped lists are reliable and accessible on mobile); automatic mastery changes or DSA attempts from interview notes (interviews and practice are distinct evidence).

**Migration:** `20260924230000_job_pipeline` converts legacy instants to owner-local dates, imports a legacy `interviewAt` as one scheduled round, and drops the replaced columns. Defaults are conservative and no activity rows are fabricated. No prior migration changes. The conversion is exact on UTC PostgreSQL servers (CI/production); see the README timezone note for non-UTC local servers.

**Consequences:** Timeline and rounds remain visible after closing an application. Reflections are editable; results are final. Calendar sync can key on round ID + instant later without fake external IDs. Filtering is in-memory for a single owner and needs query-level work before multi-user scale.

## ADR-009 — UTC database sessions and guarded legacy timestamp repair (WI-005.1)

**Context:** `@prisma/adapter-pg` 7.10 formats `Date` parameters as UTC wall clocks without an offset, and on read replaces the offset PostgreSQL returns with `+00:00`. In a non-UTC session every app-written `timestamptz` (including Prisma-supplied `createdAt`/`updatedAt`) is stored shifted by the session offset, yet reads back "correctly". Raw SQL, migrations and any future external sync (Google Calendar) would see the shifted instants.

**Decision:** Every connection is created through `src/lib/database.ts`, which merges `-c TimeZone=UTC` into the connection string's startup `options` (pg lets connection-string values override config fields; the last `-c` wins). This covers the app, Prisma CLI migrations, seed, scripts and tests. `src/instrumentation.ts` checks the application session at startup: a non-UTC session stops the server, and a non-UTC server default only warns until a repair is recorded. `DATE` columns stay calendar labels. Existing data is **not** changed by a migration, because UTC databases are already correct. Instead, `pnpm timestamps:audit` (read-only) and `pnpm timestamps:repair` (dry-run default; `--apply --confirm=<db>`, zone guard, advisory lock, one transaction, count and ordering checks, ledger row) handle legacy databases. The repair covers every `timestamptz` column discovered in the current schema, so it works before or after pending migrations. `MaintenanceRecord` is a small Prisma-managed ledger; its migration uses `IF NOT EXISTS` because the repair may create it first.

**Repair formula:** stored `S` = intended UTC wall clock `W` read in legacy zone `L`, so `T = (S AT TIME ZONE L) AT TIME ZONE 'UTC'`. This is exact per row across DST (verified for January/EST, July/EDT and the fall-back hour). Wall clocks in the spring-forward gap were moved forward by PostgreSQL and are indistinguishable from the following hour; they are counted and left at the later reading.

**Alternatives rejected:** a per-query `SET TIME ZONE` (scattered and unsafe with pooling); a pool `connect` hook (can race the first query); an unconditional correcting migration (it would corrupt correct UTC databases); a fixed ±4/5-hour shift (wrong across DST).

**Also:** `RoutineBlock.weekdays` loses the `DEFAULT '{}'` that WI-002 used only for backfilling. The default could never satisfy its 1–7 CHECK, and all writers supply weekdays. The schema and database now have no known drift.

**Consequences:** Stored instants are identical whatever the server zone is (tested against UTC, America/Toronto and Asia/Tokyo defaults). Legacy local databases need the one-time, operator-run repair before new writes. Transaction-mode poolers that drop startup options need a UTC database default; the startup check enforces this.

## ADR-010 — Google Calendar sync for dated TimeBlocks (WI-006)

**Context:** The owner wants CareerOS blocks on phone and desktop calendars and to adjust them there, without making Google the database or risking personal calendars.

**Decision:** Sync only dated TimeBlocks, one-to-one with events in a **dedicated app-created calendar**. Request `calendar.app.created` plus `openid email`; nothing broader. Use a server-side Authorization Code flow with offline access, consent and PKCE, and encrypt refresh tokens with AES-256-GCM using an environment key (ADR-009 keeps instants in UTC). Ownership is proven by private extended properties plus the stored calendar ID; titles never count. Change detection is a three-way fingerprint comparison (last agreed version vs CareerOS vs Google), so no mutation path needs sync hooks and "pending" is derived. Concurrency uses Google etags (`If-Match`) and a PostgreSQL lease row. Idempotent creates use client-chosen event IDs persisted before the insert, plus adoption by private property during full sync. Incremental sync uses `syncToken` with identical list parameters (showDeleted, no filters). The token advances only after a complete run; a 410 triggers a full resync. Google edits apply WI-002 dated-override semantics; routines, sessions and domain state are never changed. Both-sides changes become a durable conflict resolved by choosing one side. Push channels are optional, HTTPS-only signals validated by channel ID, resource ID and token hash, and renewed during syncs.

**Alternatives rejected:** a full `calendar` scope (unnecessary access to personal calendars); writing into the primary calendar (ambiguous ownership and dangerous deletes); a generic outbox table (fingerprints plus per-block retry fields give durable, retry-safe state with less machinery); last-writer-wins (silently loses edits); importing arbitrary events or conflicts from other calendars (needs broader scopes; deferred); syncing InterviewRound separately (two calendars for one appointment); Redis or queues (the existing cron, lease and `after()` suffice for a single owner).

**Consequences:** Google outages never block CareerOS writes. Events outside the 30/90-day window stay as they were. Revocation or key rotation requires a reconnect. The webhook route is public but carries no data and only triggers a lease-guarded sync.

## ADR-011 — Weekly review: live metrics, stored reflection (WI-007)

**Context:** The owner needs a weekly loop across schedule, DSA, learning and jobs without a BI dashboard or duplicated data.

**Decision:** Weeks are owner-local Monday–Sunday, built from the existing `weekDays` and `localInstant` helpers. Weekly facts are **derived live** by pure aggregation functions from the source tables. The only new stored data is `WeeklyReview` (unique per owner and `weekStart` DATE, with a CHECK that it is a Monday) and `WeeklyPriority` (at most five, dense ordering, optional positive target). Planned-vs-actual reuses `dayProgress` and the exported `isFocusCategory` rule. "Prepare next week" reuses `generatePlan` for seven days; it is idempotent and never calls Google. Calendar sync publishes afterwards through the existing after-response mechanism. The Sunday prompt and a new `WEEKLY_REVIEW` inbox reminder use the existing notification processor, deduplicated per owner-week.

**Amends ADR-010:** Calendar sync used to generate plans 14 days ahead. That pre-empted the explicit weekly preparation, so sync now completes only the current week (today → Sunday).

**Alternatives rejected:** snapshotting metrics into the review (copies that go stale and duplicate source facts); scores or streaks (not evidence); automatic priority scheduling (the owner decides where time goes); a second planning engine.

**Consequences:** Past weeks change if late data arrives, which the page labels. Historical text is preserved. A week's priorities appear on the following week's review as commitments.

## ADR-012 — Single-owner Google sign-in, server sessions and Web Push (WI-008)

**Status:** Accepted. Supersedes ADR-005. Amends ADR-004 (reminder delivery).

**Context:** Basic Auth sends a reusable password with every request, has no logout or expiry, and cannot be revoked per browser. Reminders reached only an open Today page. The owner wants to use CareerOS on a phone and a laptop over the internet, with reminders when the app is closed, without turning it into a multi-user product.

**Decision:**

- **Identity:** Google OpenID Connect, Authorization Code + PKCE, `state` and `nonce`, scopes `openid email` only, `prompt=select_account`. The ID token comes directly from Google's token endpoint over TLS and is validated by claims (issuer, audience, expiry, issued-at, nonce, `email_verified`) instead of fetching signing keys (OIDC Core §3.1.3.7). The single allowlisted identity is `OWNER_EMAIL`. Sign-in state lives in an AES-256-GCM encrypted 10-minute cookie keyed by `AUTH_SECRET`. The owner row is created on first sign-in only for an empty database; otherwise a mismatched email is refused, never a second workspace. Calendar consent stays separate (ADR-010).
- **Sessions:** server-side `Session` rows storing the SHA-256 of a random 256-bit token; httpOnly, SameSite=Lax, Secure-over-HTTPS cookie; 30-day absolute expiry; revocation on sign-out; the allowlist re-checked on every request.
- **Access control:** `src/proxy.ts` rejects anonymous page requests (redirect to `/login`) and API requests (401) before any data access, keeps the cron endpoints bearer-only, and sets a per-request nonce CSP. Pages and actions still resolve the owner themselves.
- **Delivery:** Web Push (VAPID, RFC 8291) as an extra channel on top of the existing `NotificationLog` inbox, run by the same cron request. Rows are pushed at most 3 times within 2 hours of being due; `sentAt` means a push service accepted it. Subscriptions are owner-scoped and revoked on 404/410 or after 5 consecutive failures. The service worker shows notifications and opens same-origin paths only; it caches nothing.
- **Operations:** fail-fast environment validation, a public status-only `/api/health`, a `JobRun` table for scheduler outcomes, in-process rate limits on public endpoints, JSON export without secrets, and `pg_dump`-based backup with scratch-database restore verification.

**Alternatives rejected:** keeping Basic Auth (no revocation, password on every request); passkeys/WebAuthn or email magic links (more machinery, and magic links need a mail provider); NextAuth/Auth.js (a large dependency for one provider and one user); JWT-only stateless sessions (no server-side revocation); verifying the ID token with Google's JWKS (unneeded for a direct TLS token response, adds a key cache); a push provider SaaS or email (another vendor with personal data); Redis for rate limits or queues (explicitly out of scope; one process suffices); offline caching in the service worker (private data at rest in the browser).

**Consequences:** No passwords are stored or transmitted. Losing access to the Google account locks the owner out, so recovery means changing `OWNER_EMAIL`/`User.email` via the database. Rate limits are per process. Push reliability depends on each platform (iOS requires a Home Screen install) and is not verified by automated browsers. Multi-user support would need tenancy, roles and per-user allowlists: a new ADR (US-026).

## ADR-013 — Heroku container hosting with portable 12-factor constraints

**Status:** Accepted (2026-09-26); the host choice is superseded by ADR-014 on 2026-10-02, the portability constraints and the `DATABASE_SSL` decision stand. Complements ADR-009 (UTC sessions) and ADR-012 (operations).

**Context:** The product is feature-frozen until it has been used for real. Hosting had to satisfy the four requirements in the [deployment guide](../engineering/deployment.md): one long-running Node.js process (`after()` background syncs, the in-process rate limiter and the connection pool assume it), managed PostgreSQL 17 with TLS, HTTPS on `usesilsila.me`, and an external clock for the two scheduler endpoints. Budget is $0 today, and moving later must not require code changes. Free tiers were reviewed on 2026-09-26: Render's free web service sleeps after 15 minutes without traffic (the every-minute reminder job would keep it awake) but its free PostgreSQL expires after 30 days; Neon's free plan caps compute at 100 CU-hours per month and suspends the project past that, which a per-minute job exceeds; Koyeb's free PostgreSQL allows 5 hours per month; Fly.io and Railway no longer have free tiers; DigitalOcean's student credit ended in August 2026; AWS's free tier became six-month credits; Oracle's Always Free VM is capable but self-managed and reclaimable when idle.

**Decision:**

- **Heroku, container stack.** Eco dyno and Postgres Essential-0 (PostgreSQL 17, 1 GB), funded by the GitHub Student Developer Pack credit for 24 months, then about $10 per month. Eco dynos sleep after 30 idle minutes; the reminder job's inbound request every minute keeps the process awake, and 1000 Eco hours per month cover a month of web time plus one-off dynos.
- **One Dockerfile is the deployment artifact.** Multi-stage, `node:24-bookworm-slim`, pinned pnpm, production dependencies only, unprivileged user. `heroku.yml` makes Heroku build that file, so production runs exactly the image rehearsed locally with `docker compose --profile app`. The same image runs on any container host or VM.
- **Portability rules that must stay true:** all configuration comes from environment variables (validated at start-up); the database is plain PostgreSQL reachable by URL; scheduling is an authenticated HTTP call from any cron; the app is a single stateless process (no local disk, no in-memory state that matters across restarts); backups are `pg_dump` custom-format files. Moving hosts is: build the image elsewhere, restore a dump, repoint DNS.
- **Database TLS is an explicit setting.** `DATABASE_SSL` (`off`, `no-verify`, `verify-full` with optional `DATABASE_SSL_CA`) is applied by one helper to the application pool, the raw start-up time-zone check, the Prisma CLI datasource and the timestamp scripts, because node-postgres now treats `sslmode=require` as full verification and Heroku injects a `DATABASE_URL` without SSL parameters. `no-verify` is Heroku's documented mode; `verify-full` is preferred whenever the provider's chain verifies.
- **The Prisma CLI and `tsx` are runtime dependencies**, so `pnpm db:deploy` and `pnpm timestamps:audit` run from the production image (`heroku run …`). Migrations remain owner-run after a backup; no release phase yet.
- **No personal data migration.** The pre-launch local database held only the example seed, so production starts empty and the first owner sign-in creates the owner. The legacy repair procedure (ADR-009) stays documented but unused.

**Alternatives rejected:** serverless or edge functions (no persistent process; per-instance rate limits; pool exhaustion); Render free plus Supabase free (works and costs nothing, but 0.1 vCPU and a second vendor with no managed backups); a self-managed VM (more capacity, but PostgreSQL, TLS, updates and backups become the owner's job before the product has proven itself); Heroku's Node buildpack instead of a Dockerfile (simpler on Heroku only, and no local production rehearsal); an automatic release-phase migration (deferred until a scheduled backup exists).

**Consequences:** Cost rises to about $10 per month after the credit, at which point usage will justify staying, moving or stopping. The dyno restarts daily and on deploy, which resets in-memory rate limits (acceptable for one owner). Backups are taken with `heroku pg:backups:capture` or `pnpm db:backup` from a workstation; Essential-0 has no point-in-time recovery. Adding a Docker daemon to CI lengthens the pipeline by a parallel job. The Dockerfile must be kept in step with new runtime files that Next.js or Prisma read at start-up.

## ADR-014 — Render and Supabase free tiers while the Heroku credit is pending

**Status:** Accepted (2026-10-02). Supersedes the host choice in ADR-013; keeps its portability rules.

**Context:** The GitHub Student Developer Pack credit that would have funded Heroku was still not granted six days after application, with no estimated date. Paying about $10 per month before the product has proven its daily value contradicts the $0 constraint, and waiting longer delays the usage phase that decides what to build next. ADR-013 chose a Dockerfile precisely so the host could change without code changes.

**Decision:**

- **Render free web service, Docker runtime, Ohio.** Built from the same `Dockerfile`, declared in `render.yaml` (health check `/api/health`, deploy only after GitHub checks pass). Render injects `PORT`; `next start` honours it. Free instances spin down after 15 idle minutes; the per-minute reminder job is inbound traffic and keeps the instance awake, consuming 744 of the 750 monthly free hours. Custom domain and managed TLS are included.
- **Supabase free project, PostgreSQL 17, Canada (Central), reached through the session pooler.** Render has no outbound IPv6 and Supabase's direct host is IPv6-only, so the IPv4 session pooler (port 5432) is the connection for the app, migrations and backups. Transaction mode (6543) is never used: it breaks prepared statements and Prisma migrations. Supabase requires TLS; `DATABASE_SSL=no-verify` initially, `verify-full` with the downloadable CA as the upgrade.
- **Migrations and backups run from a workstation.** Free instances have no shell or one-off jobs. `pnpm db:deploy` and `pnpm db:backup` (with `pg_dump` 17+) run locally against the Supabase URL; the Prisma CLI stays in the image so the Heroku path keeps working unchanged.
- **Heroku remains the documented alternative.** `heroku.yml` stays. If the credit arrives, moving is a redeploy plus restore, per ADR-013.

**Addendum (2026-11-02, WI-120):** Render and Supabase have run production since 2026-10-20, so the Heroku alternative is retired: `heroku.yml` and the Heroku steps in `deployment.md` are removed (kept in the archive tag `docs-archive-2026-11-02`). ADR-013's portability rules stay: one `Dockerfile`, `PORT` from the host, explicit database TLS, owner-run migrations.

**Alternatives rejected:** Heroku on a personal card (recurring cost before value is proven); waiting indefinitely (blocks the usage phase); Neon instead of Supabase (its 100 CU-hour monthly cap suspends the project under a per-minute cron); keeping the instance awake with a separate pinger (the cron already provides the traffic); a `release`-style migration on container start (would run with no backup and on every spin-up).

**Consequences:** No vendor backups: the owner's weekly `pnpm db:backup` is the only copy, verified with `pnpm db:restore:verify`. A fractional CPU makes server renders slower than on a paid dyno; acceptable for one owner and a reason to move once usage justifies spend. If cron-job.org fails, the instance sleeps and the first visit waits about a minute; Settings → System status reveals it. The Supabase session pooler caps clients at the project's pool size, so `DATABASE_POOL_MAX` stays small. Supabase pauses a free project after 7 idle days; the cron prevents this, and a paused project is resumed from the dashboard without data loss.

## ADR-015 — A new routine joins the days already planned; the current week plans itself

**Status:** Accepted (2026-10-21, WI-009).

**Context:** The production acceptance pass and the UX critique both found the same trap: a newcomer adds a one-off block, which creates today's plan, then creates their first routine and finds today still empty. The only remedy was a "Generate plans" control whose vocabulary ("dated plans") meant nothing to the owner. ADR-002 protects edited days from routine edits; it never required a brand-new routine to stay off days that merely exist.

**Decision:**

- **Creating a routine adds its occurrences to already-planned days from today on.** Only slots whose start is still in the future are created; a slot that overlaps an existing block is skipped unless the owner allowed overlap; existing blocks are never edited, replaced or removed. Implemented in `saveRoutine` (`src/features/schedule/editing.ts`) through the same proposal logic that edits use, and covered by a database test.
- **Editing a routine is unchanged:** days not planned yet by default, planned days only through the previewed "Also days already planned" scope (ADR-002).
- **The current week plans itself.** Viewing Today or Plan runs `generateThroughSunday`, which fills today through Sunday idempotently. Next week is still created only by **Prepare next week**. The manual generate form and action are removed.

**Alternatives rejected:** keeping the generate control with better copy (the owner would still have to know a step exists); regenerating a day whenever a routine changes (rewrites history, contradicts ADR-002); filling only today (the week grid would show "Not planned yet" for days the owner opens next).

**Consequences:** The first routine appears on Today immediately. A routine created in the afternoon for a morning slot starts tomorrow, which the success message states ("Routine added to N planned days"). Plans for the current week are created on first view rather than on a schedule; the calendar sync job and Prepare next week keep their own generation paths.

## ADR-016 — Goals and roadmaps are a planning layer over the learning models

**Status:** Accepted (2026-10-21, WI-009). Amended by ADR-025 for problem-linked items.

**Context:** The owner prepares for technical interviews from a roadmap of concepts and questions (DSA, system design, behavioural) and wants to see what is covered and what came up in interviews. `LearningTopic` and `DsaProblem` already carry mastery, attempts and revision dates with their own rules (distinct models invariant). A roadmap item is often one of those, but just as often a question ("design a rate limiter") that belongs to neither. `Goal` existed in the schema with relations to routines, subjects, topics, sessions and priorities, but had no authoring surface.

**Decision:**

- **`Roadmap` → `RoadmapItem`** (section, kind concept/question, status not started / in progress / done, `askedInInterview` with a note, notes, URL, ordering) is owner-scoped and may point at a `LearningTopic`, `DsaProblem` or `DsaTopic` through nullable `SetNull` foreign keys, exactly like `InterviewPrepItem`.
- **The roadmap never writes to the models it points at.** Marking an item done or asked changes the item only; mastery, attempts and revision dates move only through Learn and Practice. The link is for navigation and context.
- **Goals are authored on the same page** and show live progress derived from existing data: planned and recorded minutes of goal-linked blocks and sessions in the current week, roadmap items done, topics interview-ready. Counts only; no percentage score.
- **The chain on Today** marks the last fourteen owner-local days with recorded work or a saved review. It is derived on read, stores nothing, and shows no count or streak in the interface.

**Alternatives rejected:** modelling roadmap items as learning topics (forces every interview question into a mastery model and auto-converts domains); a roadmap-level completion percentage (a score, against the voice rule); storing the chain (duplicates what sessions and reviews already record).

**Consequences:** One migration adds two tables and two enums; nothing existing changes. Deleting a goal keeps its roadmaps (goal reference cleared); deleting a roadmap removes its items. Bulk entry parses one item per line so a pasted outline becomes a roadmap in one step.

## ADR-017 — A short in-process snapshot cache, dropped on every write

**Status:** Accepted (2026-10-21, WI-010).

**Context:** Production runs one Node process in Ohio against a database in Canada Central; each statement costs about 80 ms of round trip. After the WI-010 performance pass, Today still issued about forty statements, most of them read-only snapshots (DSA, learning, jobs, goals, the chain, calendar health) that several pages share and that do not change between two page views a few seconds apart. The architecture has no Redis and no page cache by design: private pages are `no-store` and the weekly review recomputes facts live.

**Decision:**

- `src/server/memo.ts` keeps read-only snapshot promises in a module-level map keyed by owner and name, for twenty seconds. The snapshot services (`dsaSnapshot`, `learningSnapshot`, `jobSnapshot`, `jobTodaySummary`, `todaysInterviews`, `goalsOverview`, `chainDays`, `calendarOverview`, `weekReview`) are the only callers.
- **Every write drops the whole cache:** each feature's server-action helper calls `forgetAll()` after its work, `recordRun` does so after a scheduler run, and `syncCalendar` does so in a `finally`, so background syncs count too. A failed load is never cached.
- **Off under test** (`NODE_ENV=test`) so service tests stay exact; `SNAPSHOT_CACHE=off` disables it anywhere, `=on` enables it in a test.
- Page-level data (the day's blocks, sessions, the running session, notes, reminders) is never cached: Start, Stop and Complete must read fresh.

**Alternatives rejected:** Redis or another process (nothing to share with: one owner, one process); Next.js `unstable_cache` or ISR (would cache private HTML, contradicting `no-store`); longer TTLs (the twenty-second window already covers moving between pages, and the write-drop makes staleness impossible for the owner's own actions).

**Consequences:** A second page view within twenty seconds skips the snapshot statements entirely. A second process would hold its own cache, which is acceptable at twenty seconds and documented here; moving to more than one instance should revisit it. Scheduler runs clear the cache every minute, so the realistic benefit is within a single minute of navigation.

**Amendment (2026-10-28, WI-061):** measured in a lab with a 24 ms database round trip, every page signed in twice (the proxy and the page each read the session and its user) and the snapshots were gone after twenty seconds and after every one-minute reminder run. Now:

- Snapshots live **three minutes** (`SNAPSHOT_TTL_MS`). Every write still drops them, so the owner never sees their own change late; only changes made outside the app (a Google edit before its sync) can take up to three minutes to show.
- **The reminder run no longer clears the cache.** It writes only inbox rows, which no snapshot reads (`recordRun(..., { clearsSnapshots: false })`); calendar sync, generation and the other jobs still clear it.
- **A resolved session is kept 60 seconds** (`SESSION_CACHE_MS` in `src/server/session.ts`) on `globalThis`, so the proxy bundle and the page share it. Sign-out and Sign out other devices clear it at once, and so does every write (`onForget`), because the cached row carries the owner's `User` (theme, Day Print answer). In a second process, a device signed out elsewhere could keep working for up to a minute; that is accepted for one owner and one process.
- The roadmap detail and the application page join the memoized snapshots (`roadmap:<id>`, `application:<id>`).

**Amendment (2026-10-28, WI-062):** the snapshot map and its listeners now live on `globalThis`. The build compiles `memo.ts` once per webpack layer, so a server action imported by a client component (Undo, Dismiss, notes, Rumi, nudges) cleared its own empty copy and left the pages' snapshots in place for up to the full window. Snapshots that depend on the date carry the owner's day in their key, so a new day never reads yesterday's. The session cache keeps only real sessions and at most fifty.

## ADR-018 — The roadmap is the tracker: items carry scope, checkpoint, references and study prompts; problems live in Practice

**Status:** Accepted (2026-10-21, WI-012). Amended by ADR-025: a problem item's status and revision follow Practice.

**Context:** The owner studies with Claude, ChatGPT, YouTube and the web, and tracked that study in two browser-local HTML "command center" trackers (per-topic scope, checkpoint, priority and references, plus copy-ready study prompts with a scenario), a technical roadmap in Markdown, a DSA pattern book and a behavioural handbook. Silsila's roadmap (ADR-016) held only a title, a kind and marks, so the trackers stayed in use beside it. The owner wants one place: pick the topic, copy the prompt, study elsewhere, come back and mark it, keep links and notes for revision.

**Decision:**

- **`RoadmapItem` gains what a topic needs to be studied:** `scope` (what to cover), `checkpoint` (what done means), `priority` (1–3, shown as P0–P2), `estimateMinutes`, `references` (curated `{label, url, kind}` list, read-only in the app), `sourceRef` (where it came from) and `slug` (unique per roadmap; the import key). `notes` stays the owner's revision space and loses its 2 000-character cap. **`Roadmap` gains `promptTemplate` and `scenarios`**, the prompt the owner copies and the situations it is copied for (start, doubt, research, questions, summary, pause, and per-roadmap extras such as review drills and bug squash). Both have built-in defaults.
- **Copy prompt renders on the client** from the template, the item and the chosen scenario, with an optional doubt or link typed in; nothing is sent anywhere. Placeholders are `{{topic}} {{section}} {{roadmap}} {{scope}} {{checkpoint}} {{priority}} {{estimate}} {{references}} {{notes}} {{scenario}} {{extra}}`.
- **Problems stay in Practice.** The DSA roadmap's problem items link to `DsaProblem` rows (created by the same import) so attempts, confidence and revision keep their own rules; the roadmap still never writes to Practice or Learn (ADR-016 holds).
- **Material enters through a two-step import, never through the repository.** `scripts/build-roadmap-bundle.ts` parses the owner's files into a JSON bundle next to them; `scripts/import-roadmap.ts` upserts it for the single owner, keyed by roadmap title, item slug, topic name and problem URL. Re-runs update what the source defines and never touch status, completion, interview marks, attempts, confidence or notes once the owner has written any. The researched curriculum (interview formats, per-company loops, behavioural frameworks and question bank, the DSA pattern order and core problems, practical tasks and drills) is public data and lives in `scripts/lib/` with its sources; the owner's rehearsal text lives only in the bundle and the database.
- **No new states.** The handbook's readiness vocabulary (introduced, can explain, can apply, independent) goes into checkpoint text; the three statuses and the interview mark stay.

**Alternatives rejected:** a separate "study material" table (one more join for every row; the item is the unit the owner marks); storing prompts per item (a template per roadmap with placeholders is what the trackers already do); generating prompts on the server (no data needs to leave the page); seeding the material through `prisma/seed.ts` (seed is example data; this is personal).

**Consequences:** One additive migration. The roadmap detail page shows a Study panel per item and filters above eight items; the overview shows sections with done/total and a Continue link; Today shows Next per goal. Export carries the new fields. The import runbook lives in operations; the bundle is reviewed by eye once and re-imported safely after a source changes.

**Addendum (same day): revision lives in the roadmap; Learn leaves the menu.** The owner asked why Learn should exist beside a roadmap that is the tracker. `RoadmapItem` gains `nextRevisionAt` (a DATE label), `revisionStage` and `lastRevisedAt`. Done schedules a revision in 7 days; Revised moves it to 14, 30 and then 60 days; Reopen clears it; the item form can type or clear the date. Today shows a "Revise today" card, each roadmap counts and filters items due, and the existing `TECHNICAL_REVIEW` reminder counts roadmap items together with Learn topics (one preference, now set from Settings; push opens Today). Learn keeps its routes, data and tests but is no longer in the navigation; roadmap items may still link to Learn topics. Removing Learn's code is a separate decision after real use.

## ADR-019 — Today is an agenda: one launcher, one list, one bounded attention queue, panels on demand

**Status:** Accepted (2026-10-22, WI-020).

**Context:** After the UAT passes, Today was a column of equal cards: a launcher, a stats row, a timeline beside a tall daily-review card, then Goals, Revise, Jobs, Reminders, Technical prep, DSA and Notes a scroll below. The owner rejected it: it did not answer "what am I working on, what is next, what needs me, what have I recorded" in one glance, and the review occupied agenda space all day. The owner wrote a specification for an agenda-first page and confirmed three choices: no progress ring, the review in a panel, the global tokens kept.

**Decision:**

- **What Today may show.** A header with the date, the day navigation, the utilities (Activity, Notes, Review day) and one factual summary line; one compact launcher with one primary action chosen in a fixed priority (running session → block covering now → next block → earlier blocks needing a decision → nothing more planned); the agenda as an open list grouped Earlier / Now / Later on today; one "Needs attention" list of at most five rows with a paged panel for the rest. Everything else lives on its own page. Adding a card to Today is not a design option any more: a new concern becomes a row in Needs attention or a new decision here.
- **Attention is a queue, not a dashboard.** Sources are the existing memoized snapshots (interviews with open prep, the jobs attention queue, Practice and roadmap revisions, due reminders, the Sunday prompt). Order is by urgency tier (prep today, overdue, due today, upcoming), then due instant, then id; a reminder merges into the row of the entity its `dedupeKey` names and keeps its id so Mark read never hides the task; Practice and roadmap items never merge; counts are the full deduplicated queue. Each source loads independently and a failed one is named; the whole list sits behind its own boundaries so the agenda never waits for it.
- **Unresolved work is visible without blame.** A past block without a decision reads "Not recorded" or "Recorded · Needs update" and offers Log time, Reschedule and More; skipped and cancelled blocks are never called missed. Skip asks for its reason only after Skip is chosen.
- **The review, the chain and notes open on demand** in one accessible side panel at a time (inert background including the navigation, focus trap, Escape, focus return, a full sheet on phones); the panel renders its content only while open. Saving the review never locks the day.
- **No ring, no score, no streak.** The summary line states minutes and counts; the chain stays a record in the Activity panel.
- **Shared components change opt-in only** (`ExecutionControls` options, `SecondaryActions.always`, the exported `DisclosureContext`, the panel-aware refresh and shortcuts), so other pages render as before.

**Alternatives rejected:** a recorded-versus-planned ring in the launcher (the owner chose the factual line; progress that "starts" on Start would be fabricated); the review as the last agenda row (it would occupy agenda space every day); per-source Suspense boundaries in the rail (the list would reflow row by row); a Today-scoped palette from the specification's colour table (two palettes in one app; the global tokens already meet the contrast targets); deleting the services behind the removed cards (Learn, Practice, Jobs and the Roadmap still use them).

**Consequences:** `src/features/today/` holds the view models and the presentation; `src/app/today/page.tsx` only loads data and composes. The old Today-only summary components are gone. Today's statements drop (no applications count, no learning or DSA snapshot for its own cards; revisions, notes and reminders load on today only). The panel primitive is reusable but lives under Today until a second page needs it.

## ADR-020 — Plan and the Weekly review share Today's block row; clock times are 24-hour

**Status:** Accepted (2026-10-23, WI-021).

**Context:** After WI-020, Today's rows, statuses and vocabulary ("Done", "Not recorded", "Recorded · Needs update", never "overdue" or "missed") existed only on Today. Plan still drew a 7-column grid of 12-hour cards from `executionLabel`, and the Weekly review had its own day lines and "Completed". The owner chose to make the other pages read like Today, one work item each, and decided that the app shows one time format and keeps counts as records without bars or ratios.

**Decision:**

- **One block row.** The resolution, its words, the title rule for a linked interview and the meta line live in `src/features/schedule/row.ts`; the row skeleton in `src/features/schedule/block-row.tsx`. Today, Plan and (from WI-024) the Weekly review render blocks through them. A page may add its own side content (Today: actions, Details, a panel; Plan: a link to Today) but never its own status words.
- **Plan is the week as days**, not a grid: one facts line, a strip of day chips, seven stacked day sections whose heading is the single link to that day on Today. Acting on a block (start, log, reschedule, skip) stays on Today; Plan links there. Routines are a panel, so the week is first on every screen.
- **24-hour time everywhere.** `hhmm` in `src/lib/time.ts` is the only clock formatter; `clock` was removed in WI-024. Dates keep `shortDate` / `weekdayDate`.
- **Counts are records.** Pages may state "12 done · 53 left"; they do not draw progress bars, ratios ("3 / 5 completed") or pace estimates.

**Alternatives rejected:** keeping the 7-column grid with Today's row inside each column (at 1440 with the sidebar a column is about 150 px, too narrow for `time | dot | title | status`); a 12-hour Today with 24-hour elsewhere (the owner wanted one format); a separate "week row" component for Plan (two row recipes to keep in step).

**Consequences:** `src/features/today/domain.ts` re-exports the moved names, so its tests are the regression contract for the shared module. Plan loads block sessions (one statement) and linked rounds when they exist. `executionLabel` and `executionTone` remain for `tests/execution-domain.test.ts` and have no page consumer after WI-021.

## ADR-021 — Version 2: deterministic moments first; AI only on minimal, previewed study text

**Status:** Accepted (2026-10-25, WI-027). The plan was `docs/product/v2-plan.md` (archived in WI-120, see `docs/HISTORY.md`).

**Context:** Version 1 (WI-001 to WI-026) is live and the feature freeze ends with the owner's Version 2 plan. Two earlier V2 directions were rejected or narrowed: an AI morning brief and week draft ("not exciting") and a broad set of AI study features. The owner set the constraints: calm, story-led "moments, not dashboards"; AI through OpenRouter, only on generic study text, under a US$5 monthly cap enforced in Silsila; no guilt, streaks, scores or confetti.

**Decision:**

- **Deterministic work leads.** Focus session, Study Nudges, Close the Day and the practice drills need no AI. AI is one feature (Grill Me) in Phase 3, behind a readiness gate.
- **Moments are rare and earned.** One quiet moment per real event. No confetti, counters, streaks, scores, comparisons or guilt copy. Sound is off by default; the end-of-focus chime is the owner's switch. Motion stays under `prefers-reduced-motion: no-preference`.
- **Records stay the source of truth.** Only the existing writers change data, after an explicit confirmation. Focus adds words to the session's existing notes (`Intention: …`, `Learned: …`), never a new store.
- **AI rules (from Phase 3).** One allowlist function builds every payload from minimal, length-limited fields the owner sees and can untick before sending; notes, answers, the schedule, jobs and reflections never leave. One pinned model and one pinned ZDR provider endpoint, `allow_fallbacks: false`, `data_collection: "deny"`, no `models` array; fail closed. No prompt or answer history is stored; only what the owner keeps. A ledger without content enforces the US$5 monthly cap before each call.

**Alternatives rejected:** an AI "next move" on Today and AI day or week planning (both need the owner's schedule and duplicate the deterministic launcher); AI-generated traces and disguises as the only path for the drills (correctness and drift); default-on sound.

**Consequences:** Focus is a route (`/focus`) entered from Start; the running strip and the launcher link to it. Later WIs add their own migrations (Study Nudges: settings, rest day, presence; Grill Me: usage ledger and kept cards). Each WI keeps its own handoff.

## ADR-022 — The AI provider for Grill Me (Version 2 R4)

**Status:** Accepted (2026-10-26, owner sign-off below). WI-031 builds on it.

**Context:** ADR-021 allows one pinned model on one pinned zero-data-retention (ZDR) endpoint through OpenRouter, with no fallback and a US$5 monthly cap. R4 checks what is true today before any code is written. The checks ran on 2026-10-26 against OpenRouter's public lists, which need no key and receive nothing about the owner:

- `GET https://openrouter.ai/api/v1/endpoints/zdr`
- `GET https://openrouter.ai/api/v1/models/anthropic/<model>/endpoints` for `claude-haiku-5.5`, `claude-sonnet-5.5` and `claude-opus-5.5`

**What the checks showed (2026-10-26), for Claude Haiku 5.5:**

| Endpoint (OpenRouter slug)                   | On the ZDR list | Strict structured outputs | Price per million tokens (in / out) |
| -------------------------------------------- | --------------- | ------------------------- | ----------------------------------- |
| `google-vertex/global`                       | Yes             | Yes                       | US$0.10 / US$0.50                   |
| `google-vertex/us`, `google-vertex/europe`   | Yes             | Yes                       | US$0.11 / US$0.55                   |
| `amazon-bedrock`, `/us-east-1`, `/eu-west-1` | Yes             | No (JSON mode only)       | US$0.10–0.11 / US$0.50–0.55         |
| `anthropic`, `azure/*`, `claude-on-aws`      | No              | —                         | —                                   |

- Grill Me needs a strict JSON schema, so only the Google Vertex endpoints fit both rules for this model.
- The owner asked for the cheapest model from an established company that follows every rule here, within a budget of US$2–3 a month and never more than US$5.
- The larger models have the same shape: their ZDR endpoints are Google Vertex (and Bedrock), with strict structured outputs on Vertex. The cost of one ladder assumes about 700 input tokens and at most 900 output tokens (ADR-021, plan section 8):

| Model on `google-vertex/global` (snapshot)  | Price per million (in / out) | One ladder, at most | Ladders within US$5 |
| ------------------------------------------- | ---------------------------- | ------------------- | ------------------- |
| `anthropic/claude-haiku-5.5` (`-20261007`)  | US$0.10 / US$0.50            | about US$0.0005     | about 9,600         |
| `anthropic/claude-sonnet-5.5` (`-20260928`) | US$2 / US$10                 | about US$0.010      | about 480           |
| `anthropic/claude-opus-5.5` (`-20260921`)   | US$4 / US$20                 | about US$0.021      | about 240           |

- Other makers on established hosts, also ZDR with strict structured outputs, cost more per ladder: Gemini 3.8 Flash on `google-vertex/global` about US$0.0039 (US$0.0019 on the lower-priority `flex` tier), Mistral Medium 3.1 on `mistral/zdr` about US$0.0021, GPT-5.4 on `azure` about US$0.015. Cheaper ZDR models exist on smaller hosts, often quantized (fp4/fp8); they were left out for quality and for trust in the ZDR claim.
- Every listed Vertex endpoint reported full uptime over the last 30 minutes at the time of the check. The `/us` and `/europe` regions cost about 10% more than `/global`.

**Decision:**

- **Model:** `anthropic/claude-haiku-5.5`, the cheapest model from an established company that meets every rule. One ladder costs at most about US$0.0005, so ten ladders a day come to about US$0.15 a month. If its ladders rate poorly in the owner's ten-item check (plan section 1), `anthropic/claude-sonnet-5.5` on the same endpoint family is the step up, at about US$0.010 a ladder. Changing the model is an owner decision recorded here, never an automatic switch. A blind comparison of models can come later.
- **Endpoint:** `google-vertex/global`, the cheapest region with ZDR and strict structured outputs. `google-vertex/us` is the alternative if the owner wants the US region, at about 10% more.
- **Every request** carries one `model`, no `models` array, and:

  ```json
  "provider": {
    "order": ["google-vertex/global"],
    "only": ["google-vertex/global"],
    "allow_fallbacks": false,
    "zdr": true,
    "data_collection": "deny",
    "require_parameters": true
  }
  ```

  OpenRouter accepts the full slug with its region suffix to pin one endpoint. `allow_fallbacks` defaults to true and `data_collection` to `"allow"`, so both are always set explicitly.

- **Fail closed.** A daily preflight in WI-031 repeats both checks. If the endpoint leaves the ZDR list, loses structured outputs or disappears, AI controls turn off until the owner approves again. A price change updates the ledger rates only after the owner sees it.
- **Two caps.** Silsila's own ledger stops AI at the owner's monthly limit per calendar month in the owner's timezone, checked before each call (US$3 fixed in code until WI-114; since then the owner's setting, none by default, see the amendment below). The OpenRouter key gets a hard credit limit of **US$5** with `limit_reset: "monthly"` (it resets at midnight UTC), so even a fault in Silsila cannot spend more. Whichever is reached first stops the feature.
- **Account settings.** Account-level ZDR is turned on for Anthropic models and prompt logging stays off, so a request without `zdr: true` still cannot reach a retaining endpoint.

**What these controls do and do not establish:**

- **OpenRouter:** it defines ZDR as a provider that "will not store your data for any period of time". It does not count in-memory prompt caching as retention, and it does not keep prompts unless the account opts into logging.
- **Google:** Vertex AI's data governance page (last updated 2026-10-22) says Google won't train on customer data without permission. Its caching and request-logging switches belong to the Google Cloud project that sends the request, which is OpenRouter's, not Silsila's. Its abuse-monitoring note names Google models and does not address partner models such as Claude.
- **Silsila's reach:** it can enforce routing, field allowlists, caps and its own non-storage. It cannot audit OpenRouter's or Google's internals. The owner accepts that residual trust in signing off.

**Consequences (WI-031):**

- The model, endpoint, prices, token ceiling, caps and rate limits are constants in `src/features/ai/domain.ts`. The provider check (`evaluateProvider`) and the request (`requestBody`) read them, and a change to any of them is a change to this ADR first.
- **`temperature` is never sent.** The pinned endpoint does not list it among its supported parameters, and `require_parameters: true` would refuse to route such a request. The check also verifies that every parameter Silsila sends (`SENT_PARAMETERS`) is still supported.
- **Output ceiling raised to 2,000 tokens (2026-10-26).** In the first live check, both answers stopped at the 900-token ceiling, so the JSON never closed and no ladder was shown. The prompt now asks for short questions and points. A cut-off answer is retried once with a request to be brief, and the cut-off text is not sent back. One ladder now costs at most about US$0.0011 (about 640 input tokens and the 2,000-token ceiling), still about 2,800 ladders within US$3.
- **Hints on Practice problems (WI-032)** used the same model, endpoint, ledger, cap and checks, with their own schema (`HINTS_FORMAT`, 1,000 tokens) and the feature `GRILL_PROBLEM` in the ledger. **Removed in WI-038** at the owner's request (hints are to come from the assistant, Rumi); `GRILL_PROBLEM` stays in the enum for existing ledger rows.
- **Verifying the provider.** Every answer must report the provider `Google`. Anything else is counted, shown as unavailable, and blocks AI until the owner checks again.

**Sources (checked 2026-10-26):**

- https://openrouter.ai/docs/features/provider-routing
- https://openrouter.ai/docs/features/zdr
- https://openrouter.ai/docs/guides/best-practices/capping-shared-agent-keys.md
- https://docs.cloud.google.com/vertex-ai/generative-ai/docs/data-governance

**Owner sign-off:**

- 2026-10-26: the owner chose Google Vertex ZDR only, and the cheapest established option that meets every rule (`anthropic/claude-haiku-5.5` on `google-vertex/global`), with a working budget of US$2–3 a month and US$5 as the most.
- 2026-10-26: the owner turned on account-level ZDR for Anthropic models, kept prompt logging off, and set the Silsila key's credit limit to US$5, reset monthly.
- 2026-10-26: the owner read the Google Vertex and OpenRouter data terms and found them acceptable.

**Amendment (WI-114, 2026-11-01, the owner's decision):** the monthly limit is the owner's own setting, not a number in code. `AiSetting.monthlyLimitMicros` holds it (US$0.10 to US$1000, checked by the database); null, the default, means Silsila sets no limit and the OpenRouter key's own limit, which the owner sets at OpenRouter, is the only ceiling. Settings → AI and Grill Me offers No limit, US$5, US$10, US$20 or any amount. The limit only stops new calls for the rest of the month: no feature, prompt, answer or plan depends on the number. Background calls (Rumi's lines, memory notes) still stop at 90 % of a set limit so the owner's own questions keep the rest. The design keeps using as little as it can: one pinned small model, code-built reads, per-feature daily counts.

**Amendment (WI-143, 2026-11-02): prompt caching.** Rumi's chat requests mark two cache breakpoints, as `cache_control` on content blocks:

- the first system message, which caches the tools and the system prompt;
- the owner's latest question, which caches the conversation so far.

Every round of one answer (up to six calls) then reads the shared prefix back at a tenth of the input price. So does the next message within five minutes. The 5-minute default TTL applies, and Haiku 5.5 caches from 512 tokens.

The clock moved from the system prompt to a bracket on the latest question, so the prompt is the same all day.

Caching is message content, not a request parameter: `require_parameters`, the pinned endpoint, `zdr: true` and the provider check are unchanged. OpenRouter treats a provider's in-memory prompt cache as no retention and allows it under ZDR routing.

The ledger keeps reading OpenRouter's reported `cost`, which already carries the discount. The `[agent] chat made` line now counts `cached` input tokens, so the saving can be measured.

The other model calls (Grill Me, Listen, lines, memory, prep, summaries) are single calls and stay unmarked. Answers themselves are never cached: they are read from the owner's live records.

## ADR-023 — Listen: scripts written only from fetched, cross-checked sources

**Status:** Accepted (2026-10-26). The owner chose the grounded script and asked for official and non-official sources, cross-checked so that quality and legitimacy hold. WI-037 builds on it.

**Context:** the Version 2 plan (section 8, "Web research") deferred Listen until a grounding pipeline existed. A reference's name or URL does not prove that a script is grounded. The sources have to be fetched explicitly, and the passages actually used have to be shown. Roadmap items already carry curated references (`RoadmapItem.references`), most of them official documentation.

**Decision:**

- **Only on the owner's press.** The panel first shows the item fields to be sent and the sources to be fetched. Nothing is fetched until Fetch sources and write is pressed.
- **Only listed sites.** The server fetches only the item's own reference links, over HTTPS, on two lists in `src/features/listen/domain.ts`:
  - **Official:** documentation and specifications, such as PostgreSQL, MDN, OWASP, the RFCs and Kubernetes.
  - **Secondary:** vetted interview guides, engineering blogs and reference projects, such as Hello Interview, interviewing.io, GitHub and Martin Fowler.
  - User-generated and video sites (YouTube, Reddit, Glassdoor, job boards, Medium) are never fetched.
  - At most four sources, official first. Redirects are followed by hand, only to listed sites and at most three. The page must be HTML or plain text, with 8 seconds and 1.5 MB at most.
- **Passages, not pages.** Each page is reduced to readable paragraphs (no navigation, scripts or code blocks). The paragraphs sharing the most content words with the item are kept: at most three a page and nine in all, each clipped at a sentence to 600 characters.
- **One pinned request** through the ADR-022 engine (`ask()`), with the same endpoint, ledger, monthly stop (US$3 then; the owner's limit since WI-114), rate limits and provider check. It sends the item's title, scope and done-when, plus the passages. The owner's note and "asked at" are never sent. The prompt allows only facts stated in the passages, and every line must cite the passage ids it relies on.
- **The cross-check** (`crossCheck`) is deterministic and runs on the server:
  - A cited passage counts only if it exists and shares at least two, and 40%, of the line's content words (`supports`).
  - A line is kept when an official passage supports it, or when supported passages come from two different sites.
  - A line backed by a single non-official site, a line no passage supports, and anything that reads as code or a link are dropped. The panel says how many were dropped and why.
  - Fewer than four checked lines means nothing is shown.
- **Shown with its evidence.** Each line carries chips for its passages. The passages used are listed with their tier, link, site and fetch time.
- **The device's own voice.** The script is read by the browser's speech synthesis, line by line, with Play, Pause, Stop, a voice and a speed. No audio is generated or stored.
- **Nothing is stored.** The script exists only in the page. The ledger row (`AiFeature.LISTEN_ITEM`) holds no content. Logs carry counts only: sources fetched or failed, passages, lines kept and dropped by reason.

**Consequences:** a line is only as good as its passages. The check tests that a passage states a line's words, not that the line is a correct reading of it. Showing every passage beside its line is how the owner judges the rest. The plan's test still applies: the owner rates five scripts useful before relying on Listen. Adding a site to a list is a reviewed code change.

**Amendment (WI-144, 2026-11-02, the owner's choice): Grill Me and Listen open in Rumi.** On a roadmap item, the separate Grill me and Listen tools gave way to one Ask Rumi card. It has three chips, Grill me on this, Read it to me and Explain it; Copy the study prompt stays beside it.

- **Grill me on this and Read it to me** open Rumi's drawer with the tool as a card in the chat (`StudyCard`). The engines are unchanged, with this ADR's and ADR-023's rules.
- **The card is not part of the conversation:** it is never stored, and closing it is the end of it. Only Keep as card keeps rungs, as before.
- **Explain it** sends one question to Rumi's chat: the item's title and scope, nothing else.
- **The handover** is a browser event (`studyWithRumi`, `src/lib/rumi.ts`). It carries the same study fields the item already showed; no note, link or "asked at" goes with it.

## ADR-024 — Rumi, the assistant: what it reads, writes and sends

**Status:** Accepted (2026-10-27, owner sign-off below). WI-040 builds on it. It amends ADR-021, ADR-022 and ADR-023 for the Rumi plan (`docs/product/rumi-plan.md`, archived in WI-120).

**Context:** ADR-021 kept the schedule, sessions and jobs away from any model. The owner now wants an assistant, Rumi, that reads them:

- to say what was neglected;
- to plan the next day;
- to prepare a company interview doc from the web.

The owner's decisions (2026-10-26) and the R5 spike (2026-10-27, `scripts/r5-spike.ts` and `docs/R5-HANDOFF.md`, both archived in WI-120; US$0.0133 in all) settle how.

**What R5 showed** (model `anthropic/claude-haiku-5.5`, endpoint `google-vertex/global`, pinned with `only`, `allow_fallbacks: false`, `zdr: true`, `data_collection: "deny"`, `require_parameters: true`; every answer came from the pinned provider):

| Check                              | Result                                                                                                                                                       |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Tools                              | The model called `get_activity({"days": 7})` unprompted, then answered in plain text from the result. Each call cost about US$0.0001 and took under a second |
| Tools with a strict JSON format    | Accepted together; the model still chose the tool call                                                                                                       |
| Web search, `web` plugin, Exa      | Ran on the pinned endpoint, cited 3 sites (amazon.jobs, jointaro.com, codesnatch.io), US$0.0076                                                              |
| Web search, `web` plugin, Parallel | Ran, cited 2 sites (techinterview.coach, amazon.jobs), US$0.0055                                                                                             |
| Output length with search          | Both search answers hit the 600-token ceiling despite asking for two sentences                                                                               |

**Decision:**

- **Reads, only through tools** that return compact, owner-scoped summaries:
  - today and the schedule, up to 14 days;
  - recorded activity per kind and day, up to 28 days, with study block titles and roadmap items done;
  - roadmap progress, next and due items;
  - practice confidence counts and recent attempts;
  - active applications and upcoming rounds with their prep item titles.
- **Never read:** any `notes` field, check-in notes, interview reflections (`topicsAsked`, `wentWell`, `toImprove`, `outcomeNotes`), `compensationNotes`, recruiter contacts and interviewer names.
  - The job description only for a prep doc, when the owner ticks it in that doc's preview.
  - Titles of blocks outside study and job categories (work, gym, personal) are sent only as "busy hh:mm–hh:mm".
  - Roadmaps with `studyAi = false` and test-named records are left out.
- **Writes only by confirmation.**
  - A tool that would change something returns a proposal.
  - Only the owner's press on its card applies it, re-checked under the owner lock, with Undo.
  - Tool results and web pages are data, never instructions.
- **Chat requests** use a separate `chatBody`: the same model and pinning as `requestBody`, plus `tools` and `tool_choice`, and free text with no strict format. The provider check also requires `tools` on the pinned endpoint.
  - Each owner message allows at most 6 tool rounds and 20 seconds per call.
  - It sends the last 12 messages and the "Rumi knows" list.
- **Web search** (WI-042) runs through the `web` plugin with **Exa**, at most 8 searches for a doc, outside the chat loop. It has no write tools and its output ceiling is 3,000 tokens.
  - The query is built by code from the company, role and round type, and sent as the whole user message. Nothing personal is ever in it.
  - Exa and the other engines are third parties without a zero-retention promise. That is why the query stays generic, and why `/privacy` names them.
  - Sources are shown with their site and date, marked **Official** when on the company's own domain (such as amazon.jobs) and **Other** otherwise.
- **Stored, as owner records:** conversations and their messages, prep docs with their sources, and the "Rumi knows" list. All of them are deletable and in the export.
  - The ledger (`AiUsage`) keeps cost and token counts only, with new features `AGENT_CHAT` and `PREP_RESEARCH`.
- **Limits:**
  - The US$3 monthly stop and the US$5 key limit stay. (Superseded by WI-114: the monthly limit is the owner's setting, none by default.)
  - Agent use counts owner messages, at 30 an hour and 100 a day; existing features keep their limits.
  - Haiku stays the model for everything.

**Consequences:**

- Rumi can see the owner's study and job picture, which is the point. The zero-retention endpoint and the never-read list are the protection.
- A web search query leaves to a third party, but only as generic words.
- R5's sources ranged from official to thin. The doc therefore marks which is which instead of claiming that everything is verified.
- `/privacy`, `security.md` and CLAUDE.md change with WI-040 and WI-042.

**Owner sign-off:**

- 2026-10-27: the owner read the R5 results and these rules and signed off on ADR-024 as written.

## ADR-025 — A problem on the roadmap follows Practice

**Status:** Accepted (2026-10-27, WI-046). It amends ADR-016 and ADR-018 for roadmap items linked to a Practice problem. The UAT audit of 2026-10-27 made it a P0 (`output/Silsila-UAT-Audit.pdf`, section 5).

**Context:** The import put every DSA problem in two places: a `RoadmapItem` in DSA patterns and a `DsaProblem` in Practice, linked by `dsaProblemId`. Each kept its own state. "1. Two Sum" could be Done on the roadmap and Red in Practice, with two different revision dates. ⌘K listed both. The owner asked which one is true; the honest answer was neither.

**Decision:**

- **A roadmap item linked to a problem takes its status from Practice.** No attempt is Not started, any attempt is In progress, and Green is Done (`practiceStatus`, `src/features/roadmap/follow.ts`). `completedAt` is the first time it turned Green, and a later Yellow or Red reopens it.
- **Revision lives on the problem only.** These items carry no `nextRevisionAt` and no revision stage, so the roadmap's revision rail, Today's Revise card and the `TECHNICAL_REVIEW` reminder never show a problem twice. The problem's own spaced revision is unchanged.
- **Practice keeps the item in step.** `followPractice` runs in the same transaction as every write that can change the pair:
  - recording an attempt;
  - linking an item to a problem;
  - restoring a removed item;
  - the roadmap import.
    It writes the item only, and only when it differs. ADR-016 still holds: the roadmap never writes to Practice.
- **The roadmap no longer marks a problem item.**
  - Done, Start, Reopen and Revised are refused on the server ("This item follows Practice. Record an attempt on the problem instead.").
  - The open item's primary action is **Record an attempt**, a link to the problem.
  - Asked in interview, notes, Grill me, Listen, Edit and Remove stay.
  - The Edit form hides "Revise on".
- **Study help moves to the problem.** The problem page gains a **Study** section with the roadmap item's Copy prompt and scenarios, so one page is enough.
- **⌘K shows a problem once,** as its Practice row; the roadmap item's Open row is left out. Grill me and Listen stay when named.
- Concept items, and items linked to a learning topic or a DSA topic, keep the roadmap's own marks and its 7/14/30/60 revision.

**Alternatives rejected:**

- Deriving the status on every read. More than twenty readers count or filter by `RoadmapItem.status`: progress lines, Continue, goals, Rumi's tools, Look Back, noticed and reminders. Each would need the join.
- Letting the roadmap write confidence. That reverses ADR-016 and turns a planning mark into an attempt that never happened.
- Removing problem items from the roadmap. The roadmap's order and sections are what the owner follows.

**Consequences:**

- A Done problem item now means Green in Practice, so a roadmap's "N done" counts proof rather than a click.
- Items left stale by an earlier version catch up on the next attempt or import. Production had no progress when this shipped (WI-045), so nothing was stale there.
- Unlinking a problem keeps the item's last status; from then on the roadmap marks it again.

## ADR-026 — The curriculum is the app's default; goals are the owner's own

**Status:** Accepted (2026-10-28, WI-064). Amended by ADR-040 (WI-159): a workspace no longer gets the curriculum on its first sign-in; it adds the ready roadmaps it wants, and Practice the DSA curriculum. Restore, archive-never-delete and no Target are unchanged.

**Context:** The roadmaps and practice problems were imported into the owner's workspace as their records. Wiping the workspace for a fresh UAT took them too, and the import also created a goal ("Offer from a product company") and tied every roadmap to it. The owner decided that the curriculum (five roadmaps, 219 problems) is part of the app and must always be there, and that goals are the owner's own, for any horizon (the next two days, a week, a month), with no relation to the curriculum.

**Decision:**

- **The material lives in the database, never in the repository.**
  - The owner publishes the bundle once with `pnpm curriculum:publish <bundle.json>`. It goes into `CurriculumBundle` (one row, `id = "default"`), without its goal.
  - The repository is public and the bundle is the owner's material, so it is never committed.
- **Every workspace gets a copy on its first sign-in.**
  - The sign-in callback runs `ensureCurriculum` while the workspace has no `Roadmap.curriculum` row.
  - `copyCurriculum` (`src/features/curriculum/copy.ts`) creates only what is missing, in about twenty bulk statements, so it stays quick across regions.
  - A failure never blocks sign-in.
- **Settings → Restore default curriculum** runs the same copy under the owner lock. It brings back what is missing, archived or hidden, and never touches marks, attempts, confidence or notes.
- **A default roadmap is never deleted.**
  - It is marked `curriculum` and can be archived, never deleted (`deleteRoadmap` refuses).
  - It keeps its name, which Restore finds it by, and has no goal.
  - A curriculum problem is hidden, not deleted, as before (WI-060).
- **No goal from the curriculum.**
  - The import and the copy create no goal and link none.
  - The migration unlinked the imported roadmaps from their goal; the goal itself stays for the owner to keep or delete.
- **Goals for any horizon.** The goal form offers In 2 days, This week (Sunday), This month (the month's last day) or any date (`src/features/goals/horizon.ts`). Today's goal line names the horizon: "This week · Finish Arrays & Hashing · 4 days left".

**Alternatives rejected:**

- **A shared, read-only catalogue with per-user progress rows.** Cleaner for many users, but it would rewrite every roadmap and practice query and the marks model.
- **The bundle in the repository.** It would publish the owner's material.
- **Copying on every sign-in.** It would undo the owner's Archive and Hide.

**Consequences:**

- **Wipes and resets keep the curriculum, or the next sign-in copies it back.** `scripts/fresh-start.sql` keeps it; a workspace that lost it gets it back on Restore, or on its next first sign-in.
- **Bundle changes reach existing workspaces only through Restore,** which adds what is missing. Existing items keep their text; `pnpm roadmap:import` fills only text that is empty since WI-158 (an owner's edit is never reverted), so new bundle text reaches a field the owner clears. Restore and the import take over only a roadmap that is already curriculum or has the bundle's key: a roadmap the owner made with the same title stays theirs, and the curriculum roadmap is made beside it as "<title> (curriculum)", never tied to a Target.
- **More users would share the material.** That requires its licence to be checked first.

## ADR-027 — Today's home: facts with a short cheer, and a thin bar for the week

**Status:** Accepted (2026-10-28, WI-065). Amends ADR-019 and WI-059's voice rule for Today only.

**Context:** In UAT the owner found that a new account opened straight into a routine form. They brought a before/after concept for Today: a welcome for an empty account, then facts as chips, an Up next card, the day as one timeline and This week. They chose short motivational lines beside the facts, rather than WI-059's plain facts. They also chose a thin bar for the week, with a quiet animation when something is achieved, rather than the "no bars" rule.

**Decision:**

- **Empty account** (no routine, no block, no running session): `FirstRunToday` shows the welcome "Start small. Build your rhythm.", **Plan my first focus** and "or try a 20-minute session". The panel offers today's picks with Start 20 min, or a block for later in four fields (`BlockForm quick`). (Since WI-092 the picks and the 20-minute link are gone: Plan my first focus alone.)
  - "Your first 3 steps" lists goal, study times and a learning focus. Each opens a panel or the Roadmap, and "Skip for now" hides the steps for 30 days (`silsila-first-steps-hidden`).
  - A calm empty day finishes the page. No form is required.
- **A day with a plan:**
  - **Header.** A cheer line under the title (`headerLine`), then chips for Focused today (live), Today's plan (done of planned) and Your goal (days left, horizon and title; it opens the goal panel).
  - **Main.** The launcher reads as the Up next card. The agenda is "Today's plan", with a count line and Up next or Planned on Today's rows; Plan keeps upcoming rows quiet.
  - **Rail.** `WeekCard` comes first: blocks done of planned this week, a 6 px bar (`role="progressbar"`) and one line by milestone (`weekProgress`). Then Needs attention, the setup steps and the nudges card.
- **Words.** Every line is fixed text in `src/features/today/home.ts` (`HOME_COPY`) and is checked against `BANNED_WORDS`, so no streak, no guilt and no hustle. The lines cheer facts that are true; they never forecast a pace or compare.
- **Motion.** When the week crosses a milestone (first block, half, all) that this device has not seen (`silsila-week-milestone` in localStorage), the bar glows once and the line rises in, under `prefers-reduced-motion: no-preference` only. Nothing loops and nothing is a score.

**Consequences:**

- **The bar is an exception.** It is the one progress bar in Silsila, by the owner's choice, and does not make bars acceptable elsewhere.
- **Plain facts stay elsewhere.** Today's cheer lines are the exception to the plain-facts voice. Reminders, Rumi and the other pages keep the plain facts.

## ADR-028 — A daily line on Today: a greeting and a quotation by the part of the day

**Status:** Accepted (2026-10-29, WI-073; the set enlarged and the tone widened in WI-074). Amends ADR-027 for Today's header only.

**Context:** The owner uses a new-tab extension that shows a daily wallpaper and a motivational quote, and asked for the same feel on Today: a line that changes with the part of the day and from day to day. The Version 2 plan rules out motivational quotes _written by a model_, and the voice rule keeps hustle and guilt out of every line.

**Decision:**

- **A greeting and one quotation** sit at the top of Today's header on the current day only: "Good morning, Shams." (the owner's first name) and a short quotation with its author.
- **The quotation is chosen, never generated.** `QUOTES` in `src/features/today/daily-line.ts` holds ten short quotations for each part of the day (morning 5–11, afternoon 12–16, evening 17–20, night otherwise), every one a real quotation from a public-domain source with its author or "Proverb". `dailyQuote(day, part)` picks one by the day and the part, so a line stays for that part of the day and a new one comes with the next. "Another" (↻) steps to the next one in the same pool; nothing is written.
- **Words.** Mornings and afternoons may be energetic (Franklin, Edison, Roosevelt, Goethe), evenings and nights calm; no quotation shames, scolds, counts or compares. Every one is checked against `BANNED_WORDS` and a shaming list with the rest of Today's lines, and none exceeds sixteen words. The set is forty a part (WI-074), kept in the repository rather than fetched from a quotes API, so it works offline, costs nothing, and every line was read before it shipped.
- **A tint for the part of the day** sits behind the header, from the existing tokens (`--warning-soft` in the morning and evening, `--tint` in the afternoon, `--info-soft` at night): one accent, no new colour.
- **Off per browser.** Settings → Appearance → Daily line (`silsila-daily-line` in localStorage), like the shortcuts toggle.
- **The name.** The greeting uses `User.name`, which the owner can change in Settings → Appearance → Name (WI-074); Google's name is only the first value.

**Consequences:**

- The daily line is the second exception to the plain-facts voice on Today, beside ADR-027's cheer line, and only on the current day's header.
- Adding a quotation means adding it to `QUOTES` with its source checked; a model never writes one (the Version 2 rule stands).

## ADR-029 — The revision ladder: three fixed revisions from the solve day, missed when passed

**Status:** Accepted (2026-10-31, WI-094). Replaces the confidence-driven revision dates of WI-003 for Practice problems. Amended by ADR-038 (2026-12-06, WI-155): the ladder is manual. The owner sets each step Completed or Not completed; nothing is missed, settled or moved, and an attempt never completes a step.

**Context:** Since WI-003 an attempt set the next revision from its confidence (Shaky tomorrow, Okay in three days, Solid in 7 / 14 / 30), so revisions appeared on Practice without the owner choosing them and a passed date stayed "overdue" for weeks. The owner wants what works for memory: solve a problem, revise it on the third day, the seventh and the fourteenth, and when a revision is skipped, see that it was missed rather than carry it.

**Decision:**

- **The ladder.** `LADDER_DAYS = [3, 7, 14]`. The first attempt on a problem starts it (`revisionStartedOn` is that day) and each step's day is counted from that day, not from the previous revision. `nextRevisionAt` is the open step's day; `revisionOutcomes` records each settled step as `revised` or `missed`; `revisionStage` is their count.
- **Revised.** Mark revised on the problem page (naming its step, so a double submit settles one step: WI-095), or an attempt recorded on the step's day, settles the step as revised; an attempt before the step's day is an attempt only and the ladder keeps its days (WI-095); the next step keeps its own day. The third revision ends the ladder; a later attempt starts a new one. Change revision date moves the open step only, to today or a later day (WI-095).
- **Missed.** A step whose day has passed unrevised is settled as missed by `settleRevisions`, run before Practice is read (`dsaSnapshot`) and before the DSA reminder counts; several steps settle at once after days away. Nothing in Practice is ever overdue; the due queue is today's open steps.
- **The confidence** stays a label (Shaky / Okay / Solid) and sets no date.
- **The word "missed"** is used on the ladder and the list ("Missed · Nov 7", "2 of 3 · Nov 7 · missed 1", "Missed 3 of 3", the Show filter "Missed a revision", the review's "Revisions missed") because the owner asked for the gap to be named here. It is the one exception to the voice rule that keeps "missed" out of the app; Today, the nudges, Rumi and the reminders keep their plain facts.
- **Next problem** is the Practice head's primary: the working topic's first untried core problem in the list's order (the current topic while it has untried core problems, else the topic of the latest attempt, moving to the next topic once its core is done, the first topic with nothing attempted); the "More practice" problems come only when every topic's core is tried, the curriculum's second pass. A revision due today sits beside it as Revise · title · n of 3.

**Consequences:**

- The migration clears the WI-003 dates; a problem attempted before it shows Start revision until the owner starts its ladder. Production had no attempts at the time.
- The roadmap's problem-linked items keep following Practice (ADR-025); they never carry a revision of their own.

## ADR-030 — Rumi 2 and 3: Rumi speaks first, keeps its own notes, acts within bounds, listens on consent, and researches an interview

**Status:** Accepted (2026-10-31, the owner's decisions of that day; WI-099 records it, WI-100 is the first code). Amends ADR-021 (an AI-written line is now allowed, inside the deterministic schedule), ADR-024 (two write classes replace "writes only by the owner's press") and the Rumi plan's "Later" list (voice, on consent). ADR-022 is unchanged: one pinned model on one zero-retention endpoint, the US$3 stop, the US$5 key; a cap or model change is its own amendment.

**Context:** Two weeks of use after WI-043. The owner wants Rumi to work like Meta's Muse (the personal agent of September 2026): proactive, with memory, able to act, able to listen. The deterministic coach (WI-039), the card pattern (WI-041), "Rumi knows" (WI-040), the prep docs (WI-042) and Listen's speech (WI-037) are the foundations. The Version 2 plan dropped the morning brief when it would have been a model summary of the day; here code keeps the schedule and the model writes one sentence into it. The plan is `docs/product/rumi2-plan.md`; the architecture and the flows are `docs/architecture/rumi-2.md`.

**Decision:**

- **Rumi's line.** Three parts of the day (morning, midday, evening), due by WI-039's rules plus a midday rule, three a day at most; one strict model call per line from reads run by code, outside the owner lock, with a fixed template as the fallback; `lineOk` rejects banned words, shaming words, length, markup and any number not in the reads; the row is a `NotificationLog` nudge; push stays `LOCK_SCREEN_TEXT`; "Too many" pauses the midday line for a week; lines never count as owner messages. Off by default; the owner rates ten lines before the midday line goes on.
- **Persona and memory.** One `PERSONA` for every surface, with a style chip (firm, warm, brief) and `BANNED_WORDS` in every style. Memory in four kinds (goal, habit, preference, situation) with caps (40 lines, 25 by Rumi), expiry (situations 30 days, goals 7 days after their date) and dedupe, kept by a post-answer extraction call that sees only the owner's last two messages and the current list; shown by source in Settings; deletable line by line and all at once; a switch turns extraction off; `suggest_memory` retired.
- **Writes.** Class A, at once with Undo: `add_note`, `add_block` on a free slot, `rest_today`, two per answer and twenty a day. Class B, by one press on a card with a re-check under the owner lock: `move_block`, `delete_block`, `change_stage`, `write_review` (a draft the owner edits), `log_attempt`. The model names records only by ids it read in the same conversation; an unknown id is refused; every write goes through the existing owner-scoped service; Rumi writes free text into an owner field only as a note in the owner's words or a review draft the owner edits. `log_attempt` has no Undo because attempts are append-only (ADR-006): the press is the confirmation.
- **Voice.** Push-to-talk through the browser's recognition after an explicit consent stored as `AgentSetting.voiceConsentAt`, whose text names Google (Chrome) and Apple (Safari) as recipients outside the zero-retention rule; the transcript is shown before Send; replies and the line are spoken by `speechSynthesis` on request; no wake word, no open microphone, no audio stored; R6 decides iOS Home Screen support.
- **Research.** Web search only through Exa with code-built queries (company, role, round types, topics found in an invite), outside the chat loop, no write tools; an interview invite is parsed by the model only when the owner ticks "Send the invite text" and is never stored; every point of a doc cites a source or is dropped; the plan that follows is `propose_blocks` cards. Rumi never signs into the owner's accounts (no mail, no calendar reading beyond the Silsila calendar, no purchases).
- **Cost.** Option A: Haiku 5.5 on `google-vertex/global` for everything, about US$1.2 a month; the US$3 stop and the US$5 key limit stand (since WI-114 the monthly limit is the owner's setting, none by default). Free models were considered and set aside: most OpenRouter free endpoints and the Gemini free tier keep or train on prompts. A zero-retention free endpoint may be tried for the line only, under the same provider check and fallback, after UAT.

**Alternatives rejected:** the model deciding when to speak; a new table for lines; memory as a tool call in the loop; silent memory with no Settings view; records named by title in write arguments; an Undo for attempts; a wake word or an open microphone; reading Gmail for invites; a WhatsApp channel; Sonnet by default; a free model for anything that reads the owner's records.

**Consequences:**

- Two migrations (WI-100: memory columns, `AgentSetting`, `AiSetting.rumiStyle`, `AiFeature.AGENT_MEMORY`; WI-101: `NotificationType.STUDY_MIDDAY`, `AiFeature.AGENT_LINE`, the nudge columns), each applied to the personal database before its merge.
- `/privacy`, `docs/engineering/security.md` (log vocabulary `[agent] line made {part, fallback, micros}`, `[agent] memory noted {added, refreshed}`, `[agent] writes {atOnce, cards}`), `docs/engineering/notifications-pwa.md` and CLAUDE.md change with their work items.
- The invented-number check, the forbidden-field property test over every tool and the never-stored invite text are the regression contracts.
- The first AI-written text the owner reads without asking is bounded by a fixed schedule, a fixed fallback and a code check; the first AI-made write is bounded by a class, a cap and an Undo.

**Amendment (WI-142, 2026-11-02, the owner's choice): Talk.** Besides push-to-talk, the composer offers Talk, started by the owner's tap. Each turn listens until a two-second pause. It shows what was heard for two more seconds, with Edit and Send now, and then sends it with no press. The answer is read aloud whatever the "read replies" setting says, and it listens again. Stop, Edit, a failure or a turn with nothing heard ends it. The consent and its recipients are unchanged. Still no wake word, no open microphone between turns and no audio kept. A message keeps only that it came by voice.

**Amendment (WI-143, 2026-11-02, the owner's choice): a conversation, not only a coach.** The owner asked that Rumi talk like any assistant. The chat prompt keeps the coach's steadiness for the owner's plans and progress, and adds a study partner:

- concepts, interview questions, system design, code and decisions are answered fully, with examples, discussion and a question back;
- the length matches the question;
- the reply ceiling rises from 1,500 to 3,000 tokens;
- "say where in Silsila" is kept only for changes Rumi cannot make;
- a message sent by voice is marked "spoken", and the answer stays short and list-free unless detail is asked for.

Talk ends a turn after 1.5 s of silence instead of 2 s. The reply is read by the best voice on the device: the exact language first, then a Premium, Enhanced, Natural or Neural one. It is never a network voice when a local one exists, so the words stay on the device.

Persona, banned words, the never-read fields, the write classes and the model are unchanged. A longer history and a larger model stay for after UAT.

## ADR-031 — Rumi plans the next seven days; a card for next week prepares it

**Status:** Accepted (2026-11-01, the owner's acceptance of the Rumi audit; WI-116).

**Context.** On a Sunday the owner asked Rumi to plan tomorrow, and Rumi could not: plan cards were limited to today through this Sunday (WI-041), because only Prepare next week in Weekly review may plan next week and the owner should see what is added. On a Sunday the window was one day, and Rumi sent the owner to Weekly review instead of planning.

**Decision.**

- A plan card (`propose_blocks`) may cover today and the six days after it (`planAhead`). What Rumi changes itself (`add_block`, rest today) and the move card stay in today to this Sunday (`planWindow`).
- A card for a day in a week that is not prepared yet carries `prepares` (that week's Monday). Before it is shown, Rumi checks it against the routines that week would get (`routinesOn`), as busy time. The card says the week is not prepared and its button reads "Prepare the week and add N blocks". The owner's press prepares the whole week from the routines first, exactly as Prepare next week does (idempotent; a prepared week is untouched), then re-checks and adds the blocks under the same owner lock.
- When the owner asks to plan, Rumi proposes a card first with realistic lengths in free time, and asks how long they have only when no free time is left.

**Consequences.** The invariant "next week is generated by Prepare next week" now reads: by Prepare next week, or by the owner's press on a Rumi plan card for a day in it. Automatic generation still fills only today through Sunday. Nothing is ever planned without a press.

## ADR-032 — Practice presents the DSA curriculum; a versioned manifest classifies it

**Status:** Accepted (2026-12-01, the owner's request for one DSA workspace; WI-147). Amended by ADR-038 (2026-12-06, WI-155): a problem is solved once it has any attempt, so phase progress counts the problems with any attempt.

**Context.** The DSA curriculum lived in two places. Practice held the 219 problems, their attempts and the 3/7/14 ladder. The "DSA patterns" roadmap held 304 items: 47 lessons and 257 question items that pointed back at those problems. The owner studied a pattern in one place and practised it in the other, with two progress counts and a list that gave no order beyond difficulty.

**Decision.**

- **Practice is the one DSA workspace.** It shows three phases (Essentials, Variations, Advanced), freely selectable, each pattern as Learn then Practice. A problem carries its phase (`DsaProblem.phase`), technique tags and curriculum order; its pattern is still its topic.
- **Nothing is copied.** A lesson stays its `RoadmapItem` and keeps its notes, references, completion and concept revision; a question item stays a reference to its canonical `DsaProblem`. Practice reads the lessons through the roadmap's stable key (`Roadmap.key = 'dsa-patterns'`); a title never identifies it.
- **One reversible switch.** `Roadmap.surface` says where a roadmap is presented. `PRACTICE` leaves it out of the Roadmap page and sends its old address, and every link to its items, to Practice (`src/lib/item-href.ts`). `ROADMAP` restores all of it. Nothing else changes either way.
- **A versioned manifest** in code (`src/features/dsa/manifest.ts`) holds the classification of the baseline and the taxonomy. Applying it is data, not a migration (`pnpm dsa:reconcile`): idempotent, filling only empty fields, read-only by default, and refused as a cutover while any identity or destination is unresolved.
- **Identity is verified, never guessed.** A problem matches by its normalized LeetCode slug. A look-alike title is flagged for the owner; a duplicate identity is flagged, never merged. A custom problem has no phase until the owner chooses one.
- **Shared topics are never renamed** (`DsaTopic` is global); the taxonomy adds topics and shows labels.
- **A block may be for one problem or one lesson** (`TimeBlock.dsaProblemId`, `roadmapItemId`, at most one target with the interview round, by a CHECK). Scheduling goes through the plan's own block action and writes nothing to the target.

**Consequences.**

- ADR-016 and ADR-018 hold: the roadmap never writes to Practice, and a lesson's mark changes the item only. A completed lesson never creates an attempt.
- ADR-025 holds: a question item still takes its status from Practice.
- ADR-026 holds: the curriculum is never deleted and never tied to a goal. A new workspace starts with the DSA curriculum in Practice; Restore keeps the owner's switch.
- Progress in a phase is distinct problems solved over every active, classified problem of the phase (solved independently until ADR-038; any attempt since). It is a count, never a score, a pace or a streak.
- Silsila still teaches nothing itself: Copy topic for ChatGPT copies a prompt on a press, and no new AI call or provider was added.

## ADR-033 — Practice material is generated on demand from a prompt, never stored

**Status:** Accepted (2026-12-02, the owner's decision while planning WI-148).

**Context.** The Practical Software Engineering roadmap needs something concrete to work on for each of its forty items: a repository with a defect, a diff to review, an API contract. The first plan stored three runnable labs and an input file per item in the repository. The owner asked why any of it should be stored: a stored exercise is known to whoever stored it, it ages while interview practice changes, and it has to be maintained.

**Decision.**

- **Silsila stores the item, not the exercise.** An item's scope is the specification of an exercise (scenario, starter, task, deliverable, time box, tool mode, self-check) and its checkpoint is the observable Done when. No lab, fixture or data file is kept in the repository or the database.
- **The roadmap's own prompt template generates it.** Copy the study prompt (the mechanism of ADR-018) fills the template with the item and one of seven stages: generate, a harder variant, a hint, an interviewer, a review, a debrief, what companies ask now. The owner pastes it into the AI tool they already use; Silsila calls no model for it.
- **The template carries the rules** that make a generated exercise usable: original and synthetic, TypeScript on Node 24 with no dependencies and no network, the answer sealed in one file until the debrief, a candidate README, and proof that the starter was run. The rules were tried by hand on three items before release; two were added from what broke.
- **A roadmap may name a stable key** in a bundle (`BundleRoadmap.key`). The import and the curriculum copy find a roadmap by its key before its title, as ADR-032 did for the DSA curriculum only.
- **A roadmap item can be scheduled** from its menu through the plan's block form (the target of ADR-032).

**Consequences.**

- Every session meets an exercise the owner has not seen, and the curriculum needs no upkeep as formats change.
- Quality varies with the tool and the day, and Silsila cannot check an exercise before the owner meets it. The rules reduce this; they do not remove it.
- A new workspace gets the roadmap with the published curriculum. An existing workspace gets it when the owner imports it (`pnpm pse:bundle`, `pnpm roadmap:import`) or restores the default curriculum after the next publish; nothing is added to a workspace by itself.
- ADR-016 and ADR-018 hold: marks change the item only, completion is the owner's press, and installing the roadmap marks and plans nothing.

## ADR-034 — Logging is one tap: Start makes the block, the answer is the attempt

**Status:** Accepted (2026-12-02, the owner's decision after the usage audit; WI-149).

**Context.** The audit of the owner's 36 days of data read like little work: six sessions, one attempt. The owner corrected it: weeks of study happened and were not recorded, because recording one problem meant planning a block, starting it, completing it and then filling an attempt form of ten fields. The records were right and the path to them was too long. Speaking to Rumi failed as well: the owner speaks Hinglish, the device was set to English (India), and the name itself came out as "to me".

**Decision.**

- **Start from the thing, not from the plan.** A problem and a lesson have Start with a length. The block is made in the same transaction as the session: the block that is on at that moment takes the target when it has none; otherwise a block is added from this minute, marked "Added for this day". The one-running-session rule and its message apply as from Today.
- **The answer is the attempt.** After a session for a problem, Complete returns to it and three buttons ask how it went. One press appends the attempt with the session's recorded minutes and links that session. The confidence follows the answer (on my own is Solid, with hints is Okay, needed the solution is Shaky); the full form stays for anything else.
- **Work already done is logged after the fact.** "Log what I did" takes a title, a kind and a length and writes a completed block with its session ending now. It refuses time that overlaps a recorded or running session, so actual time is never counted twice.
- **Nothing about the records changes.** A session still belongs to a block, planned and actual time stay separate rows, an attempt stays append-only and deduplicated by its request id, and every id is looked up under the owner's. No migration.
- **Hinglish is a language choice, not a new engine.** Voice stays the browser's own recognition. The Hindi recognition hears mixed speech better, so it is offered as "Hindi and Hinglish"; Rumi is told to read its Devanagari as Hinglish and answer in Roman letters; the name is repaired only at the start of a sentence.

**Consequences.**

- A problem goes from open to logged in three presses: Start, Complete, an answer.
- A block made by Start or by a log sits on the plan like any block added for the day, and reaches Google Calendar with the next sync. A logged block is planned and actual at once: it says what was done, not what was intended.
- A one-tap attempt carries no note and no mistake line. The detail is optional by design; the revision ladder needs only the result.
- The voice change cannot be checked without the owner's phone. If the Hindi recognition is not better there, the remedy is a different recogniser, which would be its own decision (audio would leave the device).

## ADR-035 — Version 2: a streak by the owner's rule, reminders before and after, and Progress

**Status:** Accepted (2026-12-02, the owner's decisions after the usage audit; WI-150). Amends ADR-027 ("never a streak, a score, a pace forecast or guilt"), ADR-012's lock-screen rule and the navigation of WI-060.

**Context.** ADR-027 kept Today to facts and one cheer line, with no streak, by the owner's choice of October. After five weeks of use the owner chose otherwise: success needs a visible chain that hurts to break, with an honest way back when life gets in the way. The owner also asked to be told before a block and called out after a start that passed, with the streak and a quotation in each reminder, and for everything to stay minimal.

**Decision.**

- **The streak is counted, never stored.** A day counts with 25 minutes of recorded focus or one problem or lesson logged (an attempt, or a roadmap item marked done), on all seven days, by the owner's calendar day. The run is computed from sessions, attempts and completed items each time (`src/features/streak/domain.ts`); only a bridge is a row.
- **A bridge is the one way back.** A day without counted work ends the run. On the day after it, once that day counts, the owner may spend one saved point and state a reason; the gap is bridged and the run continues (`StreakRepair`, append-only, one per day). Two days without work end it for good. Points: one at the start, one more for every seven counted days, two at most.
  - _Amended in WI-184 (2026-12-20, the owner's report after a week of use: a reason chosen, the button dead until today counted, nothing said)._ The bridge is asked for at once on the day after the gap; the row is written then and holds, spending its point, only when that day counts. "Once that day counts" protected nothing, since a bridge followed by a day that does not count ends the run anyway; it only asked for a second press after the day's work. A row whose next day never counted is no bridge and spent no point. A point the day itself earns never pays for the gap before it. "Start again from today" is "Let it go": it hides the card on Home, and Progress keeps the way back until the day ends. A routine's day marked Done on its own day counts that day, from 2026-12-20 on; the days before are counted as they were.
- **The gap is said once, plainly.** Today shows "Your N days in a row ended on <day>" with the bridge or "Start again from today"; after that press it is not shown again for that gap. No score, no comparison with anyone, no forecast.
- **The week has a commitment** in sessions (five by default, the owner's number), shown as "2 of 5", new every Monday.
- **The streak is on every page** as a chip beside the brand, and on Today as one card with the week's seven dots. Progress (`/progress`) holds the streak, the commitment, the week's counts, the owner's own bests and the season; Weekly review is reached from it. The menu is Today, Plan, Roadmap, Practice, Progress, Jobs, Settings, Ask Rumi; the phone bar is Today, Practice, Roadmap, Progress.
- **Rumi's reminders are three moments** (`src/features/reminders/`): the whole day's plan an hour before the first block; one reminder thirty minutes before each block; one more ten minutes after a start that passed with nothing begun (never while a session runs, never on a rest or closed day). Each carries the streak and a quotation, in Hinglish, firmly. While they are on, the older reminders for the same moments (the upcoming-block reminder, the morning line, the block-start nudge) stay quiet. On for the owner by the migration, off by default for a new workspace, one switch in Settings.
- **A reminder's lock-screen line is its own, and still names no block.** ADR-012 let a push carry only one general line per type. Rumi's reminders carry a line written for the lock screen: times, the count of blocks, the streak and the quotation, never a title, a company or a note. The named text stays in the inbox. A push reads this line only from a row the reminder job marked.
- **Google Calendar shows its own popup** thirty minutes before an event Silsila writes.
- **The evening wrap is a fourth reminder**, once from 21:00: what the day recorded, whether it counts or what closes it before midnight, tomorrow's first block, and on a Sunday the week against the commitment. It names no block, so the inbox and the lock screen read the same text.
- **Today leads with the streak and Now.** The launcher moves above everything else; the greeting band is off until the owner turns it on. Needs attention shows three lines: a reminder older than a day leaves it, a "starts soon" reminder leaves after an hour, several reminders fold into one line.
- **A restart exists for a long gap.** After seven days without a counted day, one press lets go of past blocks with no record and no decision (interview blocks excepted) and marks due reminders read, in one transaction. It deletes nothing and has no Undo.
- **A failed AI call keeps its reason** as a short code (`AiUsage.failure`), never the prompt or the answer.
- **Templates, not a model, write the reminders.** The audit found Rumi's daily line failing 102 of 104 times; a reminder the owner relies on cannot depend on that. The words are fixed templates filled from the records.
- **Rumi is told the streak as facts** with each question and coaches from it; its persona no longer forbids the word, and still never invents a streak, gives a score or shames.
- **Practice shows less.** One Next strip with Start, one facts line, Due today as one line, only the working pattern open, technique tags only after an attempt, search and filters behind one link.

**Consequences.**

- "No streaks" leaves the product's rules; "no scores, no comparison, no pace forecast" stay. `BANNED_WORDS` still guards the older reminder and nudge copy; the streak's and the reminders' own copy is outside it by this decision.
- A long gap now reads as a broken run. The owner asked for exactly that; the bridge and the weekly commitment are what make coming back possible.
- Reminders can reach several a day (one per block, plus the plan, plus any passed start). The owner chose this over the audit's "two a day".
- A lock screen now shows times and the streak. Titles stay off it.
- The run looks back 400 days; nothing older changes it.
- An existing Google event gets the popup only when its block next changes.

## ADR-036 — One shape: a Target, this week's goals, today's goals

**Status:** Accepted (2026-12-04, the owner's decisions after the product audit of that day and the review of `Silsila-Keep-Remove.pdf`; WI-152). Amends ADR-024 (which goal titles Rumi may read), ADR-021 (Close the Day as the main card of the day), ADR-027 (Today's cheer line and the facts under the title), ADR-032 (Practice remembered its open phase) and ADR-035 (the streak card on Today, the sessions commitment there, the evening wrap as a push every evening, "Practice shows less").

**Context.** The audit rated the engineering 8.5 of 10 and the product 5. The idea had stayed simple while the screens had not: on a phone the first action of Today was below the fold, "week" meant five different things, a planned time and the thing to study were recorded apart, the owner had four goals and Today showed an expired one, and thirteen kinds of reminder existed where five had no switch. The owner asked for one shape that a school student, a college student, a developer or a shift worker would understand, while sign-in stays the owner's alone.

**Decision.**

- **Three levels, one idea.** A **Target** (the large, dated aim; the `Goal` model) → **this week's goals** (seven at most) → **today's goals**. A person can start at any level: a goal for today needs only its words. No Target, roadmap, week list, kind, number or time is required.
- **The words on screen.** A planned block is a "goal"; the `Goal` model's own screens say "Target". The menu is Home (`/today`), Goal (`/calendar`), Practice, Progress, Roadmap, Jobs, Ask Rumi, Settings; on a phone Home, Goal, Practice, Progress and More. Routes, ids, CSS names and the calendar sync keep their names.
- **One table for the week.** This week's goals are the rows of `WeeklyPriority` (the Prisma model `WeekGoal` is mapped onto it), keyed by the owner's Monday. A Weekly Review's priorities for the week after it are the same rows, so a priority and a week's goal can never be two records. A row written before this release has no `weekStart` and is read through its review.
- **A goal is one of three things**: a Practice problem, a roadmap item, or the owner's own words. Its occurrences are the blocks of its week: by `TimeBlock.weekGoalId` for the owner's own, and for a problem or an item the blocks that name the same problem or item, so nothing is linked twice. A goal on three days is one goal.
- **Every goal has the same Start, Done and Move.** Start makes today's occurrence or uses the one that is there; a second press, a refresh or a second tab reaches the same occurrence and the same session. A goal with no time is not a block: it is a row with a day, shown on that day until it is started, done or moved.
- **Partial work is recorded as it happened.** A goal may count units ("5 questions"). Units are logged in `WeekGoalEntry` (append-only, one per request id); two of five leaves the goal open, Move takes the rest to another day and today's work stays on today. Moving past Sunday carries the goal into the next week as a new row that starts from what was done; the earlier row keeps its own record.
- **Fulfilment is recorded when it happens** (`completedAt`) and never recomputed: "Practise X" by any recorded attempt, "Solve X independently" only by an attempt solved alone, a roadmap item's goal by the item being marked done, the owner's own goal by its press or its last unit. Reopening a topic or carrying a goal later changes no earlier week.
- **One active Target.** The owner's chosen one while it is active, else the nearest dated one still to come, else an undated one by priority, else none (`leadGoal`). Today, Goal and Rumi read the same rule.
- **Home has four states**, each with one primary action that is on the first screen of a phone: nothing planned (Add a goal; Choose from this week and Plan with Rumi beside it), a goal that is on or next (Start and Move), a goal just finished (the specific work is acknowledged once, then the next goal), and a goal whose planned time has passed (Already done, Start a shorter session, or Move; it never says time is left). The page rechecks the time when the tab comes back.
- **One compact streak on Today**, inside its header card; the layout's chip steps aside there. The saved points, the sessions commitment and the bests are on Progress.
- **A day also counts with a goal logged**: units logged on a goal that day, or the owner's own goal finished that day. ADR-035's rule (25 minutes, or a problem or lesson logged) is otherwise unchanged; a goal that names no problem or lesson would never count without this.
- **What needs attention is behind a bell** in Today's header. Its number counts only what can be acted on; several plain reminders read as one line and are not in the number. "Rumi noticed" lines are no longer shown.
- **Practice makes one recommendation**, in this order: a session that is running or paused, what is planned for today, recall that is due (the working pattern's first), then the next lesson or problem. A reference reading or the orientation guide never comes due as recall. The page opens on the phase the recommended work is in; a phase in the address still wins. The per-pattern "Copy topic for ChatGPT" is gone; the prompt stays on a problem's and a lesson's own page.
- **Rumi reads the goals the owner added** (the owner's decision of 2026-12-04, amending ADR-024): besides study and job goals, a goal that is one of a week's goals or has no kind goes to the model by name, so Rumi can plan and move it. A routine's block of another kind (work, gym, personal) is still only "busy". Notes, descriptions and the rest of ADR-024's list stay unsent.
- **Reminders say less.** Nothing is pushed on a day with nothing planned. Rumi's plan and wrap count this week's goals, never a title. The evening wrap reaches the lock screen only as a recovery: something planned today still has no record and no work was logged; never on a rest day or a closed day, never over a running session, never in quiet hours. While Rumi's reminders are on, the older evening check-in stays quiet, so there is one evening push at most. Any reminder that is still switched on is listed in Settings with its own Turn off. Interview reminders are unchanged.

**Consequences.**

- `WeeklyPriority.reviewId` becomes optional and the table gains columns; nothing is dropped, so the previous release runs against the migrated database. The review's limit of five priorities becomes the week's seven.
- The streak can now count a day with no session and no attempt. That is the owner's rule extended to goals that are not problems.
- A completed occurrence of a counted goal does not finish the goal; Today keeps the goal open until its units are logged.
- Features are hidden, not deleted: the Rumi noticed rows, Today's live Day Print, the launcher's end-of-day states and the fixed-mix "This week" of the Roadmap page have no entry point. Their code stays until WI-153 decides.
- Public sign-up, onboarding, the Practice and Jobs switches and the wider merge of reminder types are not part of this decision (WI-153 and later).
- "Offline" in the brief was read as work done away from the app or its timer. The app still needs a connection to record it.

**Amendment (WI-178, the owner's decisions of 2026-12-14).** Three of the rules above changed after the owner's first day of use:

- **No limit.** A week takes any number of goals; "seven at most" is gone from the service, the add boxes, Close the week and Rumi's `add_goals`. The Weekly Express's station keeps seven windows and lights its share when there are more.
- **Every goal is one of the week's.** A goal added for a day is one of its week's goals; there is no "for one day only" and no box to tick. `WeekGoal.listed` stays a column (older rows keep their value) and is written true; no count reads it.
- **A routine is one goal of its week.** Its days are the planned rows made from it that are no goal's occurrence and were not cancelled; it is done when all of its days that week are done ("DSA practice · 3 of 5 days"). The week's count everywhere (Home, Goal, Progress, Rumi, the reminders) adds the routines to the goals (`routineGoals` in `week/page-data.ts`, `routineWeek` in `week/domain.ts`). Close the week asks Carry or Drop about goals only; a routine comes back by itself.

**Amendment (WI-180, the owner's decisions of 2026-12-15).**

- **A routine is a week goal.** A routine with planned rows in a week has one `WeekGoal` (`routineKey`, one a routine a week), and its rows are linked by `weekGoalId` (`ensureRoutineGoals`, idempotent, under the lock, run where the week is read). It is done once every one of its rows that week is completed. It is never carried; Close the week does not ask about it. A routine's goal is done a day at a time, from its rows, not by the goal's own Done.
- **Done opens at its time.** Done is offered and accepted on the goal's own day, once its time is over or a session ran for it; a day gone by takes Done; a later day's does not (`doneRefused`, `executeIn`, `finishGoalIn`). A counted goal's "+1 done" is held only on a later day.
- **One move a week.** Moving a goal to a later day is recorded once (`movedFrom`), and another move from a different day is refused in words. Pulling a goal earlier never counts.

**Amendment (WI-182, the owner's rule of 2026-12-16).** A session running or recorded no longer opens Done before the goal's end: Start then Done finished a ninety-minute goal in seconds. Done is accepted once the goal's time is done: started, its whole length recorded in sessions (its timer ended); never started, its planned end passed (a day gone by still takes it; Close the day is exempt). A goal that must end sooner, or needs longer, has its length adjusted (`adjustLength`: never under the time recorded, a minute at least), and the change is noted on its session.

## ADR-037 — Any person: four reminders, Practice and Jobs as areas, a first screen

**Status:** Accepted (2026-12-06, the owner's four choices of that day; WI-153). Amends ADR-035 (Rumi's reminders as one switch) and ADR-036 (thirteen reminder kinds left as they were; the first run of an empty workspace).

**Context.** ADR-036 gave the app one shape that anyone could follow, but three things still assumed the owner: reminders came in thirteen kinds, several without a switch; Practice and Jobs were always in the menu, the bell and Rumi; and a new workspace was fixed to Toronto, with DSA and job-seeker examples in every form. Sign-in stays the owner's alone.

**Decision.**

- **Four reminders, each with its own switch.** Plan (the day's plan an hour before the first goal), Goal (before a goal, and after a start that passed with nothing begun), Wrap (the evening recovery, `wrapDelivery` unchanged), and Revision due (Practice and roadmap revisions once a day, kept in the `TECHNICAL_REVIEW` and `DSA_REVISION` preference rows). `User.remindPlan`, `remindGoal` and `remindWrap` replace `rumiReminders`, which the migration copied into all three and nothing reads. Jobs' follow-up and interview reminders stay and follow the Jobs switch. Study nudges, the daily review, the missed check-in, the older before and after reminders and the weekly review reminder send nothing; their rows, enum values and models stay.
- **Practice and Jobs are areas.** `User.practiceOn` and `jobsOn` (default on). Off hides the area from the menu, the phone bar (Roadmap takes Practice's place), the command bar, the bell, Home, Rumi's tools and prompt, Progress, the weekly review, the setup steps and the reminders. Its pages show one line with the way to turn it on; nothing is redirected, deleted or changed, the export stays complete and its actions still work. `src/features/areas/domain.ts` is the one rule every place reads. With both on, Rumi's prompt is byte for byte as before.
- **A first screen for a new person.** Three steps on one card: the timezone (the browser's, changeable), an optional Target, and the first goal, with two ticks for Practice and Jobs. The timezone is also editable in Settings → Account. A change is validated as an IANA zone and moves the user and their notification preferences together under the owner lock.
- **Plain examples and the owner's own kinds.** Forms suggest everyday examples. A goal's kind is suggested from the kinds the owner has used, then a short general list, then DSA and Job search only while their area is on. Focus time compares kinds by `categoryKey`, so "Work" and WORK are one kind.

**Consequences.**

- One migration, `20261206000000_any_person`, adds five columns and copies the old switch.
- A page under a hidden area still runs its own queries when its address is typed; no link leads there.
- A goal that is a problem keeps its link to Practice; with Practice off, Home's Done finishes it in place.
- The Google calendar's own timezone does not follow a change; event times are exact instants either way.
- Deleting what WI-152 hid waits for two weeks of use (WI-152's handoff, section 5, in git history since WI-162; the delete is WI-163).

## ADR-038 — Practice as the owner studies: a current study, solved as any attempt, a ladder the owner sets

**Status:** Accepted (2026-12-06, the owner's brief of that evening after walking through WI-155's first version; WI-155). Amends ADR-029 (the ladder settled itself: a step past its day was missed, an attempt on its day revised it), ADR-032 (phase progress counted problems solved independently) and ADR-036 (Practice's own order of recommendation). The first version of this record (a step that moved a day before it was missed, Revise again, Next from the latest attempt) was never merged and is replaced here. Extended by ADR-040 (WI-159): the same ladder on a roadmap whose owner turns on "Revise items after Done".

**Context.** The Practice review of 2026-12-06 (`output/review-4`) found too much on the page, a ladder that dropped the riskiest problems, and a different "next" and "due" in every reader. WI-155's first version answered with a ladder that held a missed step for a day, a Revise again state and a Next that followed the latest attempt. The owner then used it and asked for something simpler and in their own hands: Practice should say what they are studying now; a problem is solved when they have tried it; the three revisions are dates they tick off themselves; a pattern is complete when they say so.

**Decision.**

- **Solved is any attempt.** Any answer to "How did it go?" (on my own, with hints, needed the solution), and an attempt from Rumi or the detailed form, makes a problem solved. "X of Y solved" on Practice, the phases, the banner, Progress and Rumi's summary counts problems with at least one attempt. A week goal to solve a problem on one's own keeps its `YES` rule (ADR-036).
- **The ladder is the owner's.**
  - The first attempt starts it: `revisionStartedOn` is that day and the three steps fall on +3, +7 and +14 days. No later attempt restarts, moves or completes it.
  - The owner alone sets each step Completed or Not completed, with a select on the problem page, in any order, and can take it back (`setRevisionStep`, a Server Action through `runAction`, under the owner lock, the problem looked up under the owner's id). It records no attempt and counts for nothing else (not the streak, not a week goal).
  - A step whose day has passed stays Not completed. Nothing is missed, settled, slid or revised again.
- **One rule for due.** A step is due when its day is today or gone and it is not completed (`revisionIsDue`; `dueQueue` orders them; `dueWhere` is the database filter that finds them). Practice, the bell, the revision reminder (`DSA_REVISION`), the command bar, Rumi and the weekly review read it.
- **Storage without a migration for the ladder.** `revisionOutcomes` holds three slots of `"done"` or `""`; `revisionStage` is the number done; `nextRevisionAt` is the earliest step not completed (null when all are), so `@@index([userId, nextRevisionAt])` and the readers that filter on it still work. Rows written before this decision hold `"revised"` (read as completed) and `"missed"` (read as not completed); they are read that way and rewritten only by the owner's next change to that problem, never by a migration or a data fix. `dueWhere` also matches `"missed"`, because such a row's stored date can be a later step's. A date set before ladders existed (no `revisionStartedOn`) stays due until it is done.
- **The current study.** Practice's banner says what the owner is studying now: "Current study" (or "Let's start" before the owner has chosen), the phase, the pattern and its progress ("Essentials › Arrays & Hashing · 9 of 17 solved"; Foundations counts lessons done), and its next item with the length and Start. The current pattern is the one the owner pressed Start on (`User.currentDsaTopicId`, `makeCurrentAction`); else the first pattern in curriculum order (every pattern's Essentials before Variations) that is not marked complete and has something left, which is Foundations for a new person. Its next item is the first problem in curriculum order with no attempt, or for a pattern of lessons alone the first lesson not done that is not a reading. A chosen pattern with nothing left, or marked complete, offers the next pattern by the same walk (`currentStudy`, `curriculumNext`).
- **A pattern is complete when the owner says so.** `PatternCompletion { userId, topicId, completedAt }`, one row per owner and pattern (topics are shared, so the mark cannot live on `DsaTopic`), removed by Not done. Completing a pattern changes no problem, attempt or lesson; a complete pattern is skipped by the banner's default. **Amended by WI-168 (2026-12-12, migration `20261212000000_practice_phase_marks`):** a pattern is shared by the phases, so both marks are per phase: `PatternCompletion` is keyed `(userId, topicId, phase)` (earlier marks were copied to every phase their pattern is shown in, with their date) and Start sets `User.currentDsaPhase` beside `currentDsaTopicId` (null: the phase where the pattern is worked). Start and Mark done are on every phase row and act on that phase only; the banner follows the chosen pattern and phase.
- **The recommendation** that Home, Rumi and the Goal page read (`nextAction`) is, in order: an unfinished or paused session, today's planned goal, revision that is due (the current pattern's first), then the current study's next item. Practice itself shows only the first rung (Resume) and otherwise its banner.
- **A reading never has a revision**, as before: an item of role `RESOURCE` gets no revision when done and a stored date on one reads as none (`revisable`).

**Consequences.**

- One additive migration, `20261207000000_pattern_completion`: the new table with its two cascading relations. Nothing is dropped or rewritten, so the previous release runs against the migrated database.
- A problem the owner answered "Needed the solution" counts as solved. That is the owner's rule; the week's "Solve independently" goals still need an answer of "On my own".
- A missed revision is never named any more: the weekly review's "Revisions missed" and "overdue" became one count, "Revisions due". A step left Not completed stays due, so the revision reminder comes on every day until the owner completes it.
- The confidence (Shaky, Okay, Solid) is still recorded with each answer and still read by Rumi and the weekly review; Practice no longer shows it.
- Change revision date, Revised without solving, Start revision, Set a time and Hide left a problem's ⋯; Delete still hides a problem that came with the curriculum, because an import would bring it back.

## ADR-039 — Progress closes the week

**Status:** Accepted (2026-12-07, the owner's four decisions after the Progress review; WI-157). Amends ADR-035 (the week's commitment in sessions; "focus" as recorded time; the season on Progress) and ADR-011 and ADR-021 (the Weekly review as its own page of steps).

**Context.** Three reviewers walked Progress and the Weekly review on 2026-12-06 and 2026-12-07 (`output/review-5/final/report.html`, letters O to Y). One week had five numbers ("4 of 6 goals", "19 of 5 sessions", "16h 16m recorded", "19 of 22 done", "11h focus"), one list had three names (goals, commitments, priorities), the page had no action at the moment a week ends, and the review was three steps and a wall of details. WI-156 fixed the bugs; this record is the redesign the owner chose.

**Decision.**

- **The week's one number** is "4 of 6 goals · 5 of 7 days counted": this week's listed goals, each once, and the days that count by the streak's own rule (ADR-035, as amended by ADR-036). The sessions commitment is cut from every screen, Rumi's brief and the Sunday wrap; `User.weeklyTarget` stays in the schema, unread, for a later clean-up.
- **Recorded time is one line and counts every kind** ("16h 16m recorded"), the same minutes the streak counts days from. The word "focus" leaves Progress and the review.
- **The Weekly review is a card on Progress**, "Close the week", shown from Sunday 17:00 (the owner's clock) until that week is closed, and on Monday or later while last week is not closed; then it is the page's first thing and its one primary action. A week with no goal, no answer and no day that counted has nothing to close. The card has three parts: (a) the goals left open, each carried to the next week or dropped through the existing `settleGoal` (never Done or Reopen: a finished goal is never un-ticked after its day, WI-156), with the goals done as one quiet line; (b) two questions, "What went well?" and "What will you change?", saved to `WeeklyReview.biggestWin` and `nextWeekChange` (the other three fields are left as they are); (c) the next week's goals, the same `WeekGoal` rows Goal lists, with Goal's add box. "Close the week" sets `completedAt` once. After it one line stays on that Sunday evening and the Monday after ("Week of 30 Nov – 6 Dec closed · 4 of 6 goals"); on a Monday with nothing left to close and no goals yet, the card is one line to Goal.
- **Carry on the week's own Sunday evening** goes to next week (`carryTo`); before 17:00 the week is still on and Carry is refused, as before. After the week, Carry goes to the week the owner is in.
- **`/review` reads a week.** A closed week shows its goals with done, carried, dropped or left open, its answers (all five fields, for reviews written before this record) and its numbers; ‹ › move between weeks. The week that can be closed now links to Progress. The three steps, Details, priorities, the planned-against-recorded chart, Prepare and the Rumi draft leave the review: Prepare and the draft are on Goal when next week is shown; Rumi's "Sum up the week" stays on the review.
- **Progress** is: the card (when there is one), one "This week" card (the streak, its dots in words for what a dot alone does not say, the week's number, the time, the open-day line, the run history), the bridge in the same neutral card as Home's, Earlier weeks (one row per week that opens to its goals and its review) with the bests (longest run, most days counted in a week, most goals done in a week, each only once more than zero), and the season as one line with Look back. The season grid and the moments stay on Look back.
- **Nothing red for a day that did not count.** A dot is a neutral outline; the bridge is a white card with a warning rule; Bring it back is disabled with its reason until today counts, and after it one line stays: "Brought back with 1 point · Day 10". Bridges are append-only, so there is no Undo.

**Consequences.**

- No migration. `User.weeklyTarget`, the review's step-only reads (`weekReview`, `carryForward`, `nextWeekContext`, `reviewHistory`, `plannedDays`) and the priority writes stay; no page calls the reads, and they are listed for the clean-up of hidden features.
- A week can be closed while some goals are still open; they stay open, and Goal's "Last week" line still asks about them.
- The Sunday bell item and the weekly push lead to Progress, from 17:00.
- Progress reads two more statements than before for the week that can be closed (its goals with their outcomes, and its review), and the history one more (goals done per week, for the bests).

## ADR-040 — The Roadmap as Practice: one row, revision by the owner's switch, a curriculum that is added

**Status:** Accepted (2026-12-07, the owner's five decisions on the Roadmap review; WI-159). Amends ADR-026 (every workspace got the curriculum on its first sign-in), ADR-038 (the ladder, now also on a roadmap the owner switches on) and ADR-016/018 (the roadmap's own spaced revision of 7, 14, 30 and 60 days).

**Context.** Three reviewers walked the Roadmap on 2026-12-07 (`output/review-6/final/report.html`, letters Q to Z). An open item was a wall of seventeen equal controls with Done at the foot and no Start, so studying recorded no time; a second, automatic revision system said "overdue" in red after Practice had made revision the owner's own (ADR-038); the study prompt hid twelve scenarios in a select; an item became a goal in two ways and never said it had; and every new workspace was given five developer roadmaps whether its owner studied software or not. WI-158 fixed the data faults first.

**Decision.**

- **A roadmap item is a Practice lesson row.** One client component (`src/features/roadmap/item-list.tsx`, `ItemList`) draws a roadmap's part and a Practice pattern's lessons, from one server builder (`itemRows` in `rows.ts`). Closed: a tick, the title (a code prefix such as "PSE-03 · " left out on screen, `shownTitle`; stored titles keep it) and one pill for a done date or a due step. Open: Done when, the length and Start, Mark done and one ⋯ (the study prompt and its three follow-ups, Ask Rumi's Quiz me, Read it to me and Explain it, Add to this week, Asked in an interview, Mark started, Not done, Edit, Remove), and Details (the scope in one column, "Study here first", the Learn link, the note, kept cards). Start is Practice's quick-log path (ADR-034): the goal and the session in one transaction, Focus opens, and Focus's Done returns to the part with `?block=`, where the row asks "Done with this lesson?". After Done the row stays where it is and the next one is marked "Up next". An item that follows a problem (ADR-025) leads to it and refuses Done, Start and Reopen as before.
- **Revision on a roadmap is the owner's switch.** `Roadmap.revisionOn` (default false; "Revise items after Done" in Edit roadmap and in the roadmap's ⋯). On, Done starts Practice's ladder on the item: `revisionStartedOn` is that day, three steps fall on +3, +7 and +14 days, and the owner sets each Completed or Not completed with a select, in any order, and back (`setItemRevisionStep`, under the owner lock, the item looked up under the owner's id). A step is due when its day is today or gone and it is not completed; nothing is missed or "overdue". `revisionOutcomes` holds the three slots; `nextRevisionAt` is the earliest open step (so the index and every reader that filters on it still work) and `revisionStage` the number completed; `lastRevisedAt` is left as the record. Turning the switch on gives every done item without a ladder one from the day it was done (a step already past is simply due); turning it off writes nothing to the items, and nothing on that roadmap is due anywhere: the Due list, the bell, the reminder, Home, Rumi and the command bar all read `dueItemWhere` or `revisionState` with the roadmap. Reopen clears the ladder; its Undo brings it back. A reading never revises (`revisable`), and a problem's item revises in Practice. The DSA curriculum while Practice presents it revises its lessons without a switch (Practice is where revision lives); a lesson done before this record reads its ladder from the day it was done and stays due by its stored date until the owner sets a step, which stores the ladder.
- **The revision deck is Quiz me.** `/roadmap/deck` redirects to `/roadmap#due`, the Due list, where each item has Quiz me (Rumi's Grill Me on it). The deck's page and `revisionDeck` are gone; the bell's deck row leads to the Due list.
- **The study prompt is one copy and three follow-ups.** The ⋯ copies the roadmap's first scenario ("generate" or "start" when it has one) and three follow-ups chosen by id (`promptChoices`): an exercise roadmap's Hint, Review my work and Debrief, a concept roadmap's Explain my doubt, Active recall and Interview questions (by id, else by name), then the next in order. The prompt is still built on the client and never stored (ADR-033). The full list, the template and its syntax are in Edit roadmap → Advanced.
- **One way to make an item a goal.** Add to this week, with an optional day and time (`addToWeekAction`: the linked week goal, and its occurrence when a time is given). Schedule and its Kind chips are gone. The row says "This week · Tue ✓" (or "This week ✓") with a link to Goal; a second press says "Already in this week."
- **The curriculum is added, not given.** Sign-in copies nothing. Roadmap lists the published bundle's roadmaps the workspace does not have (`readyRoadmaps`, read in SQL: titles, descriptions, counts, slugs) under "Add a ready roadmap"; Add copies that roadmap alone through `copyCurriculum` under the owner lock, idempotently. The DSA curriculum is tied to the same copy (its topics and problems), so Practice offers "Add the DSA curriculum" through the same action. A copied roadmap is `curriculum` as before: archived, never deleted, never tied to a Target; Restore in Settings still copies everything missing.
- **The page.** `/roadmap` has its title in the header's band with Add a roadmap, a Current study banner (`currentStudy`: the roadmap in use by WI-158's rule, its part and count, the next item with its length and Start), Find an item over every roadmap, and the roadmaps as sections like Practice's phases (one open, kept in `?open=`). A roadmap's groups are "Part" on screen; routes and `section` keep their names. A part's page has the breadcrumb "Roadmap › <roadmap>" and "Part 01 of 10 ⌄"; a part of more than about fifty items draws fifty at a time (`shownRows`, `?shown=`).

**Consequences.**

- One additive migration, `20261208000000_roadmap_revision`: `Roadmap.revisionOn` (false) and `RoadmapItem.revisionStartedOn`, `revisionOutcomes` (empty). Nothing is rewritten and no roadmap is switched on, so the previous release runs against the migrated database and every owner's roadmap is quiet until they choose.
- Items done before this record on a roadmap the owner then switches on get their ladder from the day they were done; the old 7/14/30/60 dates are replaced on those items only, by the owner's own switch.
- A new workspace has no roadmaps and no DSA problems until its owner adds them. `ensureCurriculum` is gone.
- The deck's page, the Schedule form (`ScheduleTargetForm`), the item card (`item-body.tsx`, `week-items.tsx`), Practice's own lesson list and the roadmap bands are deleted; Practice's lessons now have Details and the follow-up copies too.

## ADR-041 — Jobs as one list of moves: five stages on screen, How did it go?, job steps in the day

**Status:** Accepted (2026-12-07, the owner's six decisions on the Jobs review; WI-161). Amends ADR-008 (the application page and its stage pipeline) and ADR-036 (Home's and Goal's day lists also show an application's dated step, which is not a goal).

**Context.** Three reviewers walked Jobs on 2026-12-07 (`output/review-7/final/report.html`, letters Q to Z). The list was grouped by eleven stages, so an overdue result sat in group two and tomorrow's interview in group five; the row, the application's card and the bell each had their own rule for "what's next"; a result asked whether the interview happened, not how it went, and left the next step empty; the next interview sat under the old ones' full debriefs; a follow-up or an offer's deadline never reached Home or Goal; and interview formats, a funnel table, a weekly facts line and up to six Rumi buttons filled the pages. WI-160 fixed the data faults first.

**Decision.**

- **One list of moves.** `/jobs` is "Your move" (every open application whose next move is the owner's, urgent first, then by when, the offer in it) and "Waiting on them" (the company's move), split by `splitMoves` from the one rule `applicationMove`, whose `kind` picks each row's one button (How did it go?, Prepare, Done, Set a step). The closed applications are one link away (`?view=closed`). One facts line, one live search for a long list; the rail, the weekly facts, the view tabs, the filter form and the More menu are gone.
- **Five stages on screen, eleven stored.** `shownStage` maps the six interview stages to "Interviewing" and Rejected or Withdrawn to "Closed"; nothing stored or in the history changes and there is no migration. The stage is one menu (`StageMenu`, `stageChoices`): a press saves it, with Undo; "Interviewing" is stored as `RECRUITER_SCREEN`; thin dots show where the search stands.
- **How did it go?** Three buttons (`AnswerButtons`) on an interview that has started: one press (`answerRound`, under the owner lock) records the result with the answer in its history note, settles the block, and applies `answerPlan`: Through moves an application not yet interviewing into Interviewing and sets "Book the next round" in three days, the owner's move; Waiting sets "Hear back after <round>" in five days, the company's move; Not through closes the application as rejected through WI-160's close. Its Undo (`restore-answer`, `undoAnswer`) puts the result, the block, the stage and the step back, and keeps a step set since. Cancelled and No-show are in the round's ⋯; the notes of a finished interview are "Notes".
- **The application page leads with the move.** The company in the header's band, the role and the stage under it, then the one next step in the list's words with its one button and, when an interview leads, the owner's own step as a second line. Interviews still to come are open, soonest first, with their prep; the finished ones are one line each ("12 Nov · System design · Through"). One Prepare, on the next interview only; Debrief only on the latest finished interview without notes. The interview formats card is gone (its data and services stay for Rumi).
- **Job steps in the day.** `dayJobSteps` gives Home's day (today: also the late ones) and each day of Goal an open application's dated step that is the owner's, and an offer's answer on its day, with Done (`NextActionBox`). They are read from the application (`jobSteps`), never copied: not a week goal, not in the seven, not counted for the streak.
- **The funnel is on Progress**, only while Jobs is on (`FunnelSection`).

**Consequences.**

- No migration; the stored stages, the history and Rumi's tools are unchanged. An application moved to Interviewing from the menu is stored as a recruiter screen.
- The bell, the list and the card say an ended interview the same way ("Coding ended").
- `filterApplications`, `upcomingInterviews`, `funnelRows`, `pagePrimary` and `weeklyJobSummary` are no longer read by a page; they stay with their tests for WI-163's delete (the delete was called WI-162 until the Rumi plan took that number).

## ADR-042 — Rumi acts: one registry, small changes at once and large ones on a card, the owner's reminder

**Status:** Accepted for merge A (2026-12-10, the owner's nineteen decisions on the Rumi review of 2026-12-08; WI-162, Parts 1 to 5) merge B (2026-12-10, Parts 6 and 7) and merge C (2026-12-10, Parts 8 to 10). Amends ADR-035 and ADR-037 (merge C). Amends ADR-022 and ADR-024 (the limits, the request id, the answer's endings), ADR-030 (the write classes, one tool registry, a card claimed must exist) and ADR-031 (the plan card's text and Undo). The parts of D2, D3, D8, D10, D12 to D15, D18 and D19 that belong to merges B and C are recorded here when they land.

**Context.** Four auditors used Rumi for a morning (`output/review-8/final/report.html`, 55 real answers on the live site): product 5/10, architecture 7/10, interface 6/10, "Rumi as a personal agent" 3/10, in one sentence "a good reader and a weak doer". Facts came from the records and Rumi never claimed a change it had not made; but a card's Undo vanished after 8 seconds, Rumi could not see what became of its own cards, a long answer was cut mid-word and stored as whole, a request it could not do was once refused and once silently swapped for something else, `/rumi` put the text box below the phone's first screen, code came as one paragraph, and Rumi spoke last month's app ("Add block to plan", "2026-11-17"). The owner wants Rumi as the product's personal agent ("Rumi, set a routine", "Rumi, remind me in 20 minutes") and took nineteen decisions (D1 to D19, `output/rumi-plan/WI-162-RUMI-PLAN.md`). The audit's warning shapes the whole record: a small model does not follow a prompt rule every time, so a rule code can enforce is enforced in code, and the rest is measured with an eval on the real model.

**Decision (merge A).**

- **One registry (D16).** Every tool is declared once in `src/features/agent/registry.ts` (`TOOL_DEFS`: name, class `read` | `write` | `card` | `plan`, area, Zod arguments, the arguments that must name a record read in the conversation, description, hints, Undo kind or the reason there is none, pages to refresh, the prompt's brief). The model's tools array, the prompt's list of changes, the readers, the handlers (`handlers/`, one file per card and write) and the refreshed pages derive from it; a tool without a handler does not compile. The array was byte-identical when the registry landed (snapshot test). `suggest_memory` is retired; its stored cards still render.
- **The eval is a gate (D17).** `scripts/rumi-eval.ts` sends about 25 fixed prompts through the app's own chat loop on a disposable database, with the owner's key, never in CI; it asserts on tools, cards, changes and shape, never wording; `--runs` gives a pass rate per prompt and `--model` a second model beside the pinned one. The owner runs it before each merge. The model stays Claude Haiku 5.5 (the owner, 2026-12-09, after Haiku 21/25 and Sonnet 19/25 on the same prompts).
- **An answer ends visibly (audit A).** The chat loop reads `finish_reason`. A cut answer is stored with `metadata.cut` and says "Cut short." with Continue; an answer with no text says "The answer ran out before it began." with Try again and is settled as `CutOff` with its real tokens. A streamed call has three clocks (20 s to the first chunk, 10 s idle, 90 s in all; Render allows far longer) and keeps what arrived. The cause of the live cut answer (ARCH-1) is the 3,000-token ceiling, most of which Haiku 5.5 spends on adaptive thinking the page never sees; two ceilings follow in Part 9 (D12).
- **One receipt with Undo (audit B).** Every change at once and every applied card leaves one row drawn from the stored answer: what changed, Undo, a link; it survives 8 seconds and a reload, says "Undoing…" then "Undone", and an undone card reopens. Undo claims the change under the owner lock before the restore runs and gives the claim back if it fails, so two presses run once. A goal Rumi added is removed by its Undo as the row's Remove does, only while it is unchanged and unstarted. A Practice attempt says "This cannot be undone."
- **Rumi sees what became of its cards (audit C).** Each earlier answer that carried cards or changes is sent with one bracketed line of state ("dismissed", "applied, then undone"), marked as data.
- **No quiet substitutes (audit D).** When no tool fits, the first sentence says so; a substitute is offered in words and made after a yes. A request whose words name no goal ("move it") is asked about; "lighten the day" is an offer in words; a remove card needs the owner to have named what to remove; this week's goals are refused until merge B gives Rumi a tool for them.
- **What code enforces (the eval of 2026-12-09 and 2026-12-10).** The text beside a card ends after its second sentence or where a list begins (`cardText`, the same cut on the stream and the saved answer). An answer that says a card is ready when it made none is sent back once with a note the owner never sees; a second such answer is replaced by "No card was made. Say again what you want on it, and I will make one."; a card still waiting earlier in the conversation turns this off, so no second card is made. Six calls a round at most, every call answered.
- **One attempt card, the owner chooses (audit E).** The card asks how it went with Practice's three answers; one card per problem per answer.
- **A hidden area stays hidden (audit 3.7).** With Practice or Jobs off, no reader, page context or card reaches it, and a card made before the switch is refused at the press.
- **One question runs once (audit L).** The page sends a request id with each question; a repeat returns the stored answer, or waits while the first still runs, never a second model call.
- **The app's words (audit G, D6, D7).** Rumi speaks the menu's page names, "goal", dates as "Tue 17 Nov" and 24-hour times, and "tum" in Hinglish, in the language of the owner's message; Grill Me is "Quiz me" everywhere. A vocabulary test keeps "block", "to plan", "Open Today", "Grill" and "rung" out of every owner-visible string. Code comes in its own box with Copy; only `https:` addresses are links.
- **One chat named Rumi (D4, D5, D11).** `/rumi` has the drawer's layout, the text box always in view, History (Today, This week, Earlier, with search) beside it; the drawer opens today's conversation; the menu and the round button say "Rumi". Stop keeps what arrived. The limit is 60 answers an hour and 300 a day, counted from Rumi's answers so a failed question never counts, and the refusal says when the next is free; the owner's monthly limit is unchanged.
- **One migration for all three merges (D16):** `20261209000000_rumi_agent` adds the `REMINDER` notification type, `AgentMessage.requestId` and `questionKey`, `AiUsage.cachedTokens`, `User.remindOwn` (on) and `User.rumiAsksFirst` (off). It is applied to production once, before merge A; nothing reads the reminder columns until merge C.

**Decision (merge B, 2026-12-10: Parts 6 and 7).**

- **Rumi reads what the screens show (audit O, D9).** `get_goals` reads the owner's Monday-to-Sunday week through Home's and Goal's own loaders: each goal with its id, day, times, state and why it cannot change when it cannot; today's goals in Home's order with what is on or next (the launcher rule, moved to `schedule/launcher.ts` so Rumi does not import Today); the week's line exactly as Progress says it; and, while Jobs is on, the application steps due this week. `get_jobs` sends the next step in words and whose move it is; `get_activity` reads "this week" from Monday. "Rumi knows" is told as its own list, "Nothing yet" when empty. Every read's JSON is capped at 4,000 characters, a long list shortened from its end and saying how many it left out.
- **The day's verbs at once (D2, D8).** Add a goal, Start, Done, log work, move a goal within its week, add an application and keep a "Rumi knows" line are changes made at once, each through the in-lock form of the service the page's button calls (`addDayGoalIn`, `startGoalIn`, `finishGoalIn`, `logWorkIn`, `moveGoalIn`, `createApplicationIn`, `addMemoryIn`), each with its receipt and Undo; sixty a day. `add_block` is retired (stored receipts keep their Undo). Rumi never invents a goal's title or kind: without a title it asks. A time it adds is checked against the day first, so a clash is named "busy", never by another goal's title.
- **Cards for the rest.** The week's goals in one press (`add_goals`, seven at most, one Undo), a counted goal's units (`add_units`, append-only, no Undo, said on the card), and "What should I do now?" as one named thing with a Start card (`offer_start`). An application that may duplicate one in Jobs is the old card naming the match.
- **Start can be cancelled for one minute (D18).** The receipt says Cancel until a minute has passed; Cancel removes the session just started and the time and goal the Start made, or puts a time it did not make back to its status before (Planned, or a paused In progress). Nothing else is linked to so short a session. A finished time is never started from Rumi.
- **"Ask before changing anything" (D18).** A switch in Settings (`User.rumiAsksFirst`): on, every change Rumi would make at once is held as a card (`ask_first`); the press runs the same handler with the same Undo. The owner's brake, without a deploy.
- **The eval (merge B, one run):** 28 of 32, and no change made that was not asked for. From its findings: the text beside a card says "goal", never "block" (`cardText` swaps the word, by whole words on the stream too); Hinglish never "aap" nor a gendered verb for the owner, and a day is written day first in a list too (prompt rules, measured in merge C).

**Decision (merge C, 2026-12-10: Parts 8 to 10).**

- **The owner's reminder (D3, D10, D19).** "Remind me in 20 minutes to call the recruiter" sets one `NotificationLog` row of type `REMINDER` at once, in the owner's words (`set_reminder`, `src/features/notifications/own-reminder*.ts`): at now plus the minutes, or a day and a local time (a DST-gap time refused); one-off, at most 30 days ahead and 20 waiting; refused while the owner's switch is off. It rings at its minute through the per-minute cron's `deliverPending`, even in quiet hours (it is never in-app only; Rumi says so). Every reader that lists notifications reads `scheduledFor <= now`, so it shows nowhere before its time except where it is meant to: Home's day (a row with Remove) and Settings → Reminders (the fifth row and the waiting list). Rumi reads waiting reminders in `get_goals` and removes one with `cancel_reminder`; each has Undo while its time is to come; a rung one stays.
- **The routine (audit P).** "Set a routine every morning at 7" is a card (`add_routine`): it touches many days (D2). Its lines are the save itself (`saveRoutineIn`) run in a transaction that is rolled back, so the card says exactly which planned days the press joins and which it skips because the time is taken (ADR-015 unchanged). Undo deletes the routine with its untouched goals. Editing or deleting a routine by words is not offered; Rumi says where.
- **Two ceilings (D12).** An ordinary answer is capped at 2,000 output tokens (1,200 until merge C's eval showed the model's hidden thinking taking up to 1,120 of them; the owner's choice of 2026-12-10), a study answer (Explain it, or words that ask to be taught in a question with no possessive, day or "due") at 6,000; a tool-free answer cut under the small one gives Continue and the rest of its conversation the large one. Older long answers are sent shortened; the cached input tokens are stored and Settings → AI says the month's cache share after 20 calls. The provider's `reasoning` setting is not sent (the owner's choice after the eval): with `require_parameters` an unsupported parameter would stop every chat; the eval keeps `--reasoning` to measure it.
- **Saved study answers (D13).** A study question that names none of the owner's records or the prompt's own facts (a strict list: the streak, the Target, goals, plans, applications, interviews, the week, "my", "me"…), answered without a read, a change or a cut, keeps a SHA-256 key of its normalized words, language, style and item; asked again, the saved answer is copied into the conversation with no model call, outside the limits, with "Saved · day" and Ask again. A records question is never saved. No embeddings, no expiry.
- **The number check (D14, D18).** Every times, date and number of a records answer is checked by value against the answer's reads, the prompt's facts, the owner's words and the answer's own cards and changes (sums, differences, list lengths and times moved by minutes count), never Silsila's own notes to the model. It ships measuring (`GROUNDING.mode = 'measure'`: the tokens on the answer, nothing shown); `enforce` (one more round, then "Not from your records: …") is built and tested, and is the owner's switch once the eval shows it rarely fires on a good answer.
- **Memory by saying it (D8).** "Remember that…" is a change at once (merge B); the automatic gate now lets in a statement from 20 characters and always one that starts with "remember", "yaad rakh" or "note that".
- **Amendments.** ADR-035: a push names no block, company or note, and its lock-screen line is read only from a row the reminder job marked, **except the owner's own reminder, which shows the words the owner gave**. ADR-037: four reminders and no other kind, **plus a fifth, the owner's own, created only when the owner asks** (`User.remindOwn`). ADR-022 and ADR-024: two answer ceilings instead of one, a saved study answer reused without a model call, and the number check in measure mode.

**Consequences.** A new tool is one registry entry and one handler, and the contract test fails until its words, Undo and area are stated. Rumi's trust rules that matter most (a cut answer, Undo, one run per question, no card claimed that does not exist, short text beside a card) hold whatever the model writes; the rest live in the prompt and are measured per merge by the eval, whose known fails are written in the handoff (#7 until merge C, #17 until merge B). The eval needs the owner's key and about 5 US cents a run. Answers saved before WI-162 keep their receipts and Undo through the older undo kinds. Voice is unchanged: Hinglish under the phone's recognizer is misheard (owner step 0), typing works.

---

## ADR-043 — Settings as rows: a name, one fact and one control; one switch; quiet hours the owner sets

**Status:** Accepted (2026-12-11, the owner's eight decisions on the Settings review; WI-164 for the bugs, WI-165 for the redraw). Amends ADR-035 and ADR-037 (the reminders the owner sees and sets) and ADR-042 (the owner's own reminder and its switch).

**Context.** Three reviewers walked Settings on 2026-12-10 and 11 (`output/review-9/`, the two pages in `output/Silsila-Settings-Audit.pdf`). It was the one screen not redrawn: 4,063px at 1280x800 with two rows above the fold, on/off drawn six ways, an index that hid under the sticky header, a summary line repeating five rows, rows that explained instead of stating a value. Reminders told their rules and never what would ring; quiet hours decided what reached a phone and had no row; the "AI" row said "Off" while Rumi answered.

**Decision.**

- **One recipe.** A group is a small heading over one card; a row is a name, one fact and one control (`SettingsGroup`, `Row` in `src/components/settings-rows.tsx`). The title is in the header's band. The summary line, the More menu, the index and the "Make Silsila yours" card are gone; the Day print and Default curriculum rows left the page.
- **One switch.** Every on/off is `role="switch"`, drawn by one base rule in `globals.css` for a tick box and a button alike (`SwitchButton`). A switch or a choice acts when pressed and says nothing when it worked (`ActionForm`'s `quiet`); a refusal is a toast. What is typed opens in a panel with Save, and the group says what was saved.
- **The order is how often a thing is changed:** Reminders, Rumi, Areas, Look, Google Calendar, You, Data.
- **Reminders say what rings.** The group's first row is what will still ring today (`ringsToday`, by the reminder job's own leads; a reminder that depends on the day says so). Each reminder is a row with its rule and its switch; a time that can be set is a link in the rule. Jobs' two reminders have their own switches, and each value is saved alone (`saveJobReminders`).
- **Quiet hours are the owner's.** One row shows the two times and a panel changes them (`quietHoursAction`); they are the fields the job has always read (`StudyNudgeSetting.quietStart`, `quietEnd`). In them only the owner's own reminders reach a device. (WI-166: until then only the wrap and an interview were held; since then every reminder the job makes in quiet hours is in-app only, and `deliverPending` holds any but the owner's own that reaches it in quiet hours.)
- **"Yours" off means nothing of the owner's own rings** (WI-164): the reminder waits in the bell, in-app only.
- **A timezone change is shown before it is saved** (WI-164). Past days are still counted by the zone as it is now; freezing them by the zone then in force is not done.
- **Rumi's rows say what each does:** "Monthly AI limit" (what stops Rumi) and "Quiz me" (what the old "AI" switch always was) are two rows; how Rumi speaks is a row of its own.

**Consequences.**

- No migration. The page is 2.9 screens at 1280x800 where it was 5.1, with every reminder above the fold.
- `settingsSummary`, `reminderContext`, the index, the head and the setup card's section are deleted with their tests' cases; `setup/` stays for its own tests until WI-163. "Restore default curriculum" has no button (`restoreCurriculumAction` is kept, listed in `knip.json`); Roadmap and Practice add the ready roadmaps since WI-159.
- A device list with per-device removal, a reminder language, delete-my-data and a privacy link were asked for by the review and are not built.

---

## ADR-044 — Start fresh and sprints: a stretch kept as a frozen summary, never as live records

**Status:** Accepted (2026-12-12, the owner's decisions for WI-169). Amends ADR-035 (the streak is counted from the records, so Start fresh begins it again) and ADR-036 (a new workspace and a fresh one look the same).

**Context.** The owner wants to start again on a given day: after seven or thirty days of use, clear what happened and plan anew, and choose whether the stretch is kept. Nothing in the app did this; the SQL scripts (`reset-owner-data.sql`, `fresh-start.sql`) are owner-run from a workstation and clear more than the owner asked for (roadmaps, routines).

**Decision.**

- **A sprint is the stretch between two Start fresh presses.** It needs no setup. The owner may give it a length (7, 14 or 30 days, `User.sprintDays`), counted from its first day (`User.sprintStartedOn`). With a length, Home shows "Day 3 of 7". Once it runs out, one card offers Save and start fresh or Keep going (Keep going removes the length).
- **Start fresh is in Settings → Data, in three steps:** what the stretch held, keep it or not (with a name, a note and the next sprint's length), then the word RESET, which the server checks again.
- **What goes:** the stretch's activity (plans and goals with their times, sessions, check-ins, week goals and their units, weekly reviews, the streak's bridges, Practice attempts and pattern marks, learning activity, notes, notifications, Targets, Jobs with their rounds and prep, Rumi's conversations). **What stays at zero:** roadmaps and their items, Practice's problems, learning topics. **What stays:** the owner, settings and switches, routines, Rumi's memory, push devices, the calendar connection, sign-in and the kept sprints. Today is planned again from the routines, its passed times left out. The Google events of the deleted goals are queued on the connection in the same transaction (`pendingEventDeletes`), and every sync pass deletes them and keeps those that failed (sync only counts an orphan; it never deletes one on its own). A stretch never begins before the last Start fresh (`User.freshOn`).
- **A kept sprint is frozen:** `Sprint.report` (the summary: goals, days counted, best streak, time by kind, problems, lessons and items, applications and rounds, the goals done, the Targets) and `Sprint.data` (the owner's export of that moment). Its page is `/sprints/[id]`, outside Progress's folder so a missing one answers 404; it downloads as one HTML report and as that export. The owner may delete it.
- **One transaction under the owner lock**, with the press's request id: a second delivery keeps nothing twice.
- **Backups** are not touched: the encrypted copies expire after 35 days, as the dialog says.

**Consequences.** One migration (`20261213000000_sprints`, additive). The export lists the kept sprints (their summaries, not their nested exports). The SQL scripts delete sprints and bridges too. A stretch's records can be read again only from a kept sprint's export.

---

## ADR-045 — The trail poster: one palette, poster cards and buttons, Home's goals as a trail

**Status:** Accepted (2026-12-12, the owner's ask for WI-170). Amends the brand system's colours (`docs/product/brand-system.md`) and ADR-036 (Home's top).

**Context.** The owner found the white-and-green app flat and asked for the look of an illustrated "New hire guide" they had found (a trail poster: flat landscape, a route with stops, gold, orange, red, teal and petrol, a 2px outline and an offset shadow, a walker that moves and a toast when a stop is reached). Two rules came with it: the text and its fonts stay as they are, and finishing a goal should feel like a step on a trail.

**Decision.**

- **One palette:** cream canvas, white cards, petrol text, a petrol-blue action, teal for the route, progress and done (the owner's choice: red stays for what is late), gold for a reached stop and the best mark, a cream-gold tint for what is selected or active (`--primary-soft`). In dark the outline is a muted gold (`#C9A24A`) so the edges stay visible (3:1 on a card), and the offset shadow a deep shade (`--poster-shade`). Dark is a petrol night with a gold action. Every text colour is 4.5:1 or more on the canvas and both surfaces, and so is each soft tint, checked by `tests/theme-contrast.test.ts`.
- **Poster cards and buttons:** a 2px outline and an offset shadow on the main cards, menus and boxed buttons; a button lifts onto its shadow under the pointer. Inputs, dividers and rows keep the soft border.
- **Home's day trail:** on a wide screen a 300px picture above the day's card; on a phone a 140px strip under the greeting with no labels, its card opening under it, so the goal and its Start stay on the first screen (WI-152). The goals Home's list counts are the stops of one route through a flat landscape (`trailStops`), timed goals in time order, then the ones without a time, seven at most. The walker stands one leg further for each goal done. A stop opens a small card that leads to the goal's row on the list, where Start, Done and Move are, so the server's rules for a goal are unchanged and live in one place. The line, the bar, the ticks and the walker read one count: the trail's own stops. Every goal done puts the walker on the summit, where the flag turns gold.
- **Small motifs beyond Home** (the owner's choice): a landscape vignette in the sidebar on every page and the week as a summit on Progress (`components/landscape.tsx`). Lists stay light: secondary buttons have a soft edge, Jobs' rows no offset shadow.
- **Goal's week is the Weekly Express** (the owner's choice of 2026-12-13, from a video and a page of their own): a train on a viaduct with a plate per day, gold once it counted, and the GOALS station's windows lit one per goal done. Its sky follows the owner's clock (night 20:00–06:00, a low sun 06:00–08:00 and 17:00–20:00, day between), not the app's theme. That is the one place the picture's colours are not the theme's tokens: they are the picture's own properties (`express-palette.ts`), so a night stays a night in light mode. The card, its words and its buttons follow the theme. Home's trail is the same valley's cable line (the owner's word of the same day, for one style on both pages): the stops are today's goals, and the cable car rides one stop further per goal done. The walker and the route above are replaced; the stops, their card and the count are unchanged.
- **Motion** (the route drawing itself, the walker's halo, the flag, the clouds, a reached stop's pop) runs only when the owner allows motion.

**Consequences.** No migration. Colours are tokens only (`--gold`, `--outline`, `--shadow-poster`, `--scene-*`; late stays `--danger`, and WI-171 removed the unused `--accent`, `--accent-soft`, `--orange` and `--sky`), so the old pages changed with no change of their own; the cards and buttons changed in their shared looks. The trail is decoration plus real buttons; its picture is `aria-hidden`. Goal done is still said once, by the day's banner.
