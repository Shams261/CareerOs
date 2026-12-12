# Release criteria

What a release of Silsila must meet, and where the current one stands. First written for the audit of 2026-11-02 (WI-145); brought up to date for Version 2 on 2026-12-12.

## Current release

- **Live: Version 2** (4.0.0 in the CHANGELOG's numbering): WI-147 to WI-168, 2026-12-02 to 2026-12-12. Its steps and work items are in the [roadmap](ROADMAP.md#version-2-is-live-2026-12-12). Earlier: 3.1.0 (closed on 2026-11-03), 3.0.0, 2.0.0, 1.0.0 (live since 2026-10-20) and 0.1.0.
- **Deployed:** `main`, which Render deploys after CI passes on the merge commit. The last merge is WI-168 (`5fef584`), with Render's deploy `success`.
- **Latest migration in production:** `20261212000000_practice_phase_marks` (WI-168), applied by the owner after a verified backup, before the merge.
- **A merge is live only when Render reports `success` for its commit.** `/api/health` and a green CI do not prove it: on 2026-12-10 three merges failed to deploy because their migration had not reached production, and the site kept serving the previous commit (WI-164's handoff, section 7).
- Version numbers live only in the CHANGELOG; the repository has no version tags (its tags are `baseline/wi-002`, `wi-003-verified`, `wi-004-verified` and `docs-archive-2026-11-02`).

## The gates

Every merge to `main` passes these. "CI" is the Quality workflow (`.github/workflows/quality.yml`), which runs on every push to `main`, `feat/**`, `fix/**` and `chore/**` and on pull requests.

| Gate                                                                    | Where                                          | Notes                                                                    |
| ----------------------------------------------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------ |
| No high or critical advisory in production dependencies                 | CI                                             | `pnpm audit --prod --audit-level high`                                   |
| Lint and formatting                                                     | CI, local                                      | `pnpm lint` (ESLint and `prettier --check`)                              |
| Types                                                                   | CI (inside `next build`), local                | `pnpm typecheck`                                                         |
| No unused files, exports or dependencies                                | CI, local                                      | `pnpm exec knip`                                                         |
| Documentation links                                                     | CI, local                                      | `pnpm docs:check`                                                        |
| Migrations apply to a fresh database; the seed is repeatable            | CI                                             | `pnpm db:deploy`, then `scripts/verify-seed.ts` (the seed run twice)     |
| Every test, database suites included                                    | CI, local                                      | `pnpm test:ci` on a disposable migrated database                         |
| Production build                                                        | CI, local                                      | `pnpm build` (`next build --webpack`)                                    |
| The runtime image builds and refuses to start without its configuration | CI                                             | the `image` job                                                          |
| Browser journeys with axe, Chromium                                     | CI on every push, local                        | `pnpm test:e2e` against the production build                             |
| Browser journeys with axe, WebKit                                       | CI weekly and by hand (WebKit workflow), local | `pnpm test:e2e:safari`; run by hand before a release that changes the UI |
| Browser journeys with axe, Firefox                                      | Local                                          | `pnpm test:e2e:firefox`                                                  |
| A schema change: upgrade test from the previous migration               | CI (`test:ci`)                                 | a `*-migration.test.ts` per migration                                    |
| A schema change: drift check                                            | Local                                          | `prisma migrate diff --exit-code`; not run by CI                         |
| A schema change: applied to production before the merge                 | The owner                                      | verified backup first ([checklist](../engineering/backup-restore.md))    |
| Rumi on the real model                                                  | The owner, before a merge that changes Rumi    | `scripts/rumi-eval.ts` with the owner's key, never in CI                 |
| UI checked at about 1440 and 390 px                                     | Local                                          | no console error, no horizontal overflow, axe clean                      |

## Criteria

Each line says whether it is verified, by what, or still pending. The evidence for Version 2 is the gate results in the handoffs of WI-166 to WI-168: lint 0 errors, typecheck and knip clean, `test:ci` 223 files and 1,402 tests (WI-168), and the journeys in Chromium, Firefox and WebKit (36 of 36 in each for WI-168, with its 404 journey; 35 of 35 for WI-167).

### Functional

| Criterion                                                                                                                                                                                                                                                         | Status                            | Evidence                                                                                          |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- | ------------------------------------------------------------------------------------------------- |
| Every page renders signed in, without a page error, a console error or a CSP violation                                                                                                                                                                            | Verified (local production build) | e2e journey "every page loads…": 14 routes and one detail page each of Practice, Jobs and Roadmap |
| A missing record answers 404                                                                                                                                                                                                                                      | Verified (local production build) | e2e journey "a missing record answers 404" (WI-168)                                               |
| Core journeys: the first screen, a goal through Focus to Done, the first routine, a roadmap item, a practice attempt, an application and How did it go?, Rumi's changes with receipts and Undo, the owner's reminder, Close the week, Close the day, ⌘K, Settings | Verified (local)                  | 35 Playwright journeys in `e2e/journeys.spec.ts`, three browsers                                  |
| Generation is idempotent and never overwrites an edited goal                                                                                                                                                                                                      | Verified                          | `tests/database.test.ts`                                                                          |
| One running session per owner                                                                                                                                                                                                                                     | Verified                          | the partial unique index; `tests/execution-database.test.ts`                                      |
| The streak is counted from the records; a bridge is checked under the lock                                                                                                                                                                                        | Verified                          | `tests/streak-domain.test.ts`, `tests/streak-database.test.ts`                                    |
| Every Undo runs once                                                                                                                                                                                                                                              | Verified                          | `tests/undo-seal-wi167.test.ts` (WI-167)                                                          |
| Rumi keeps a change and its Undo when the model fails afterwards                                                                                                                                                                                                  | Verified                          | `tests/agent-writes-database.test.ts`                                                             |
| DST: a repeated time on the spring-forward day never stops a week or the reminders                                                                                                                                                                                | Verified                          | `tests/domain.test.ts`                                                                            |
| Real Google Calendar sync on the owner's account                                                                                                                                                                                                                  | Pending (owner)                   | only the fake Google is exercised in tests                                                        |
| Real push on the owner's Android phone (Chrome and the installed app), none in quiet hours                                                                                                                                                                        | Pending (owner)                   | —                                                                                                 |

### Security

| Criterion                                                             | Status                        | Evidence                                                                                                                      |
| --------------------------------------------------------------------- | ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Only the allowlisted owner can sign in; private routes need a session | Verified                      | `tests/proxy.test.ts`, auth tests                                                                                             |
| Every action and read is owner-scoped                                 | Verified                      | the `*-security.test.ts` suites (Today, Practice, Roadmap, Jobs, Review, Rumi, and WI-166's), Rumi's tools and cards included |
| CSP with a nonce, HSTS, frame denial, no sniffing                     | Verified (production headers) | a read-only request to `/login` on 2026-11-02; not re-read for Version 2                                                      |
| Cron endpoints refuse without the bearer secret                       | Verified                      | `tests/proxy.test.ts`                                                                                                         |
| Public endpoints are rate-limited, the health check included          | Verified                      | `tests/proxy.test.ts`                                                                                                         |
| Calendar tokens: AES-256-GCM with a 16-byte tag enforced              | Verified                      | `tests/calendar-domain.test.ts`                                                                                               |
| No high or critical advisories in production dependencies             | Verified on every CI run      | `pnpm audit --prod --audit-level high`                                                                                        |
| The public privacy contact is the address the owner intends           | Pending (owner)               | `/privacy` shows `PRIVACY_CONTACT_EMAIL`, or falls back to `OWNER_EMAIL`                                                      |

### Browsers and devices

| Criterion                                                      | Status               | Evidence                                                                                       |
| -------------------------------------------------------------- | -------------------- | ---------------------------------------------------------------------------------------------- |
| Chromium (desktop)                                             | Verified             | e2e on every push                                                                              |
| WebKit (Safari's engine)                                       | Verified (emulation) | e2e weekly in CI and locally for each UI work item                                             |
| Firefox                                                        | Verified (emulation) | `pnpm test:e2e:firefox`, locally for each UI work item                                         |
| The owner's Android phone (Chrome, installed app, push, voice) | Pending (owner)      | emulation is not a device; there is no iPhone to check, so Safari rests on the WebKit journeys |

### Mobile and layout

| Criterion                                                 | Status                                                                                    | Evidence                                                                                                                                          |
| --------------------------------------------------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| No horizontal overflow at 390 px and about 1440 px        | Verified for each UI work item                                                            | the browser check in each handoff; the eight-width sweep (320 to 1440 px) was last run for WI-145                                                 |
| Touch targets at least 24 px (WCAG 2.2 AA) on phones      | Verified at WI-145, with listed exceptions (inline links, the skip link, a hidden submit) | that audit's small-target probe                                                                                                                   |
| Row menus (⋯) stay on screen and never cover the next row | Verified (WI-146); built in WI-168                                                        | a phone-width journey opens a roadmap item's ⋯ and checks its list is inside the viewport; Goal's menu opens downward and makes room since WI-168 |

### Accessibility

| Criterion                                                                          | Status       | Evidence                             |
| ---------------------------------------------------------------------------------- | ------------ | ------------------------------------ |
| axe (WCAG 2.2 AA tags) reports no violation on the journeys' pages, light and dark | Verified     | e2e `accessible()` in three browsers |
| One type scale; no page sets its own rem size                                      | Verified     | `tests/type-scale.test.ts` (WI-168)  |
| Screen-reader walkthrough                                                          | Not verified | no assistive-technology run yet      |

### Performance

| Criterion                                         | Status             | Evidence                                              |
| ------------------------------------------------- | ------------------ | ----------------------------------------------------- |
| The public health check answers quickly when warm | Measured at WI-145 | production, 5 requests: 0.10–0.36 s total             |
| Signed-in page timings in production              | Not measured       | no signed-in production requests are made by an audit |
| Zod stays off the shell and public pages          | Verified           | `tests/boundaries.test.ts`                            |

### Data integrity

| Criterion                                                       | Status                 | Evidence                                                                         |
| --------------------------------------------------------------- | ---------------------- | -------------------------------------------------------------------------------- |
| Migrations apply cleanly; upgrade from the previous migration   | Verified               | CI's `db:deploy` on a fresh database; the migration tests in `test:ci`           |
| Schema matches migrations                                       | Verified per migration | `prisma migrate diff --exit-code` run locally (WI-168: no difference); not in CI |
| Append-only history; unique keys for retries; CHECK constraints | Verified               | schema and database tests                                                        |
| Time rules (DATE labels, UTC instants, UTC sessions)            | Verified               | time and DST tests                                                               |

### Deployment, backups and integrations

| Criterion                                                | Status                                           | Evidence                                                                                                                                                    |
| -------------------------------------------------------- | ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Render deploys only green `main`; live means `success`   | Verified for WI-168                              | Render's deployment status for the merge commit                                                                                                             |
| Daily encrypted backup with a restore check              | Workflow present                                 | `.github/workflows/backup.yml` (daily 07:23 UTC)                                                                                                            |
| A timed restore (RTO)                                    | Verified 2026-11-02                              | the owner's first drill: 3 s from download to a verified restore (`docs/engineering/backup-restore.md`); a new database and repointing Render are not timed |
| External uptime monitor                                  | Set up by the owner on 2026-11-02 (Better Stack) | [operations](../engineering/operations.md); `.github/workflows/uptime.yml` is a second check                                                                |
| Scheduled jobs fresh                                     | Watched                                          | `/api/health` reports `jobs`; the uptime checks fail when it is not `ok`                                                                                    |
| AI provider check (zero data retention, pinned endpoint) | Verified in tests; production runs it daily      | `tests/ai-*`                                                                                                                                                |

## Remaining production risks

1. **Free tiers.** A sleeping instance, 0.1 CPU and a 500 MB database; the app in Ohio and the database in Canada Central, so every statement crosses regions.
2. **Recovery point of a day.** Supabase Free keeps no provider backups; the daily dump is the only copy.
3. **TLS without certificate verification** to the database (`DATABASE_SSL=no-verify`).
4. **In-process rate limits, cache and Undo seals**: correct for one instance only; a restart ends the Undos still on screen.
5. **Manual device checks** (push, quiet hours and voice on the owner's Android phone) are not automated; no real iPhone is available, so iOS Safari is covered by WebKit emulation only.

## How to release

The gate in [CONTRIBUTING](../../CONTRIBUTING.md#the-gate), then the [release checklist](../engineering/operations.md#release-checklist): a green branch run, a verified backup, a migration applied to production with an explicit `DATABASE_URL` before the merge, the merge, Render's `success` for the merge commit, then `/api/health`, a smoke test and the log.
