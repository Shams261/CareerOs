# WI-168 handoff: the final audit's last items

Date: 2026-12-12. Migration `20261212000000_practice_phase_marks`. Branch `fix/wi-168-audit-last`, cut from WI-167's tip (`c724889`; WI-167 merged as `2863149`). Not committed.

## 1. Why

WI-166 and WI-167 fixed the final audit (`output/review-10/`, `output/Silsila-Final-Audit.pdf`). Four items were left, and the owner asked for them on 2026-12-12:

- Practice's marks per phase (this needs a migration);
- the full type scale;
- a missing record answering 404;
- Undo for "It was cancelled".

The small leftovers came along: UX-9, T2-19, and the https-only sources of a prep document. Two agents did the Practice marks and the type scale; I did the rest and joined the work together.

## 2. What changed

**Practice per phase (T1-8, finished). ADR-038 is amended.**

- The migration is additive and runs in one transaction:
  - `User.currentDsaPhase DsaPhase?` is added.
  - `PatternCompletion` gets `phase DsaPhase NOT NULL DEFAULT 'ESSENTIALS'`, and its primary key becomes `(userId, topicId, phase)`.
  - Each earlier mark is copied to every phase its pattern is shown in, keeping its `completedAt`. "Shown in" means the phases of the owner's visible problems, plus the lesson rule: Practical Coding and Code Review & Bug Squash are Advanced, the rest Essentials. A pattern shown nowhere keeps one Essentials row.
- The previous release keeps working on the migrated database. This was checked with the old generated client: its `upsert` is a select then an insert without a phase, which the default fills; its read and delete work too.
- `markKey`/`isMarked` and `currentStudy` take a phase (`workspace.ts`).
- `PatternControls` shows Start and Mark done on every phase row, and each form posts its phase.
- `setCurrentTopic` and `setPatternComplete` take the phase and run under the owner lock.
- The toasts name the phase.
- The export includes `currentDsaPhase`, and the SQL scripts clear it.

**One type scale (UX-4, UX-7, UX-8, UX-10, UX-14, UX-9, T2-19).**

- Tokens in `@theme`, each with its line height and a phone size in `:root`:
  - `text-statement` 24/20, `text-card-title` 18/17, `text-section` 17, `text-row` 15, `text-row-2` 14;
  - `text-label` 11.5, `text-body` 15, `text-small` 13 (meta; `text-meta` is already a colour), `text-pill` 12.
- `TEXT_SIZES` in `src/lib/utils.ts` teaches Tailwind Merge these names, for `cn` and `ui`.
- Role constants in `classes.ts`: `STATEMENT`, `CARD_TITLE`, `SECTION_HEADING`, `ROW_TITLE`, `ROW_META`, `LABEL`. `EYEBROW` is now 11.5 with 0.1em tracking.
- Home, Goal, Progress, the review, Jobs, Settings, Practice and Roadmap are on the scale. `tests/type-scale.test.ts` refuses any `text-[…rem]` or `text-[…em]`. Its only exceptions are Rumi's sleeping "z"s and inline code, which are sized relative to the text around them.
- One Done look; one card corner and the token shadow on Home's and Goal's day card.
- On a phone, a list's rows lay out one way.
- The header keeps its right edge on Rumi and Focus (`data-gutter`).
- Goal's ⋯ menu opens downward and makes room (`MoreMenu` `room`), so it never covers a neighbour's Start.
- Progress's card titles are now Inter, by the strict scale. To keep Cormorant there, add `font-display` back on the two titles.

**A missing record answers 404 (T2-18).**

- Cause: the root `src/app/loading.tsx` was a Suspense boundary above every page. Its fallback started the stream before `notFound()` ran (Next 16, `streaming.md`).
- The placeholder is now `PageLoading` (`src/components/page-loading.tsx`). It is used as `loading.tsx` only in folders with no `[id]` page below them: today, calendar, focus, progress, rumi, settings, review, dsa/drill, roadmap/deck.
- Practice's, Jobs' and Roadmap's index pages load under the top progress bar.
- A journey checks that `/jobs`, `/dsa`, `/dsa/learn` and `/roadmap` with a missing id answer 404, and `/today` answers 200.

**Undo for "It was cancelled" and No-show.**

- `recordRoundResult` returns `restore-round-status` with the round and its block's state. It does this only for a scheduled round with no stage move.
- `restoreRoundStatus` puts back Scheduled and the block's state:
  - once, under the lock;
  - only while the result is still the one being undone, and the application is open;
  - with one more timeline line.
- It is sealed like every creating Undo.

**Prep sources (SEC-6's last part).** The prep page draws only stored sources with an https address (`prep/service.ts`). They were already collected that way.

## 3. Owner steps: the migration, before the merge

1. Backup:
   ```bash
   PATH=/opt/homebrew/opt/libpq/bin:$PATH DATABASE_URL=<Supabase session-pooler URL> DATABASE_SSL=no-verify pnpm db:backup
   ```
2. Verify on Docker PostgreSQL 17, and go on only after "Restore verified.":
   ```bash
   DB_PORT=5433 docker compose up -d db
   PATH=/opt/homebrew/opt/libpq/bin:$PATH RESTORE_VERIFY_SERVER_URL=postgresql://careeros:careeros@127.0.0.1:5433/careeros pnpm db:restore:verify backups/careeros-<timestamp>.dump
   ```
3. Deploy, always with an explicit `DATABASE_URL`:
   ```bash
   DATABASE_URL=<Supabase URL> DATABASE_SSL=no-verify pnpm db:deploy
   ```
4. Then CI, the merge, and Render's `success` for the merge commit. `/api/health` reports `schema: current` once the migration is applied.

Rollback: the migration is forward-only. The previous release runs on the migrated database, so Render's rollback is enough.

## 4. Tests

New:

- `tests/practice-wi168.test.ts` (9)
- `tests/practice-wi168-database.test.ts` (2)
- `tests/practice-phase-migration.test.ts`: the upgrade from `20261209000000_rumi_agent`, the expanded rows, the old release's insert, the new key
- `tests/type-scale.test.ts`
- `tests/jobs-wi168-database.test.ts` (3)
- the 404 journey

Changed on purpose:

- `tests/practice-wi167.test.ts`: the two T1-8 tests, now per phase.
- `tests/dsa-database.test.ts`: `completed` holds `topic:PHASE` keys.

## 5. Gates

- Migration:
  - a clean deploy on a fresh database;
  - the upgrade test;
  - the drift check: no difference;
  - the seed twice, then `verify-seed`.
- Lint: 0 errors. Typecheck and knip are clean.
- `test:ci`: 223 files, 1,402 tests.
- The build and the journeys in three browsers: see the commit.
