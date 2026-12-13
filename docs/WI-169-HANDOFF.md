# WI-169 — Start fresh and sprints

**Date:** 2026-12-12 · **Branch:** `feat/wi-169-start-fresh` · **Migration:** `20261213000000_sprints` · **ADR:** ADR-044

## 1. What the owner asked

After Version 2 went live the owner asked for three things, as three work items in this order: Start fresh with sprints (this one), the new look with Home's day trail (WI-170), and a landing page (WI-171). Their decisions for this one (2026-12-12):

- Reset clears **activity only**: roadmaps, Practice and routines stay, back at zero; account, settings, Google and sign-in stay.
- A **sprint is the stretch between two resets**, with an optional length. Reset asks "save it as a sprint, or not", then the owner types RESET.

## 2. What changed (the owner's words)

- **Settings → Data** has three new rows: **Sprint length** (None, 7, 14, 30 days), **Saved sprints** (a link to Progress), and **Start fresh**.
- **Start fresh** opens a panel in three steps:
  1. **The stretch:** "12 Nov – 12 Dec · 31 days · 14 of 22 goals · 19 days counted · best streak 9 · 26 h recorded".
  2. **Keep it?** Either save it as a sprint (with a name and a note) or start fresh without saving. This step also sets the next sprint's length.
  3. **Type RESET.** The button stays off until RESET is typed. The panel says the backups keep a copy for up to 35 days.
- **After Start fresh**, Home opens. Today holds only what the routines plan from now on. With a length, the greeting has a "Day 1 of 7" chip.
- **When the length has run out**, Home shows one card: Save and start fresh (it opens Settings → Data) or Keep going (it removes the length).
- **Progress → Sprints** lists the kept sprints. Each one opens at `/sprints/[id]` with:
  - its facts and time by kind;
  - the goals done and the note;
  - Download report (a single HTML file), Download data (the export of that day), and Delete sprint (asked again in the page).

## 3. Code

- **Migration `20261213000000_sprints`** (additive, safe for the release before it):
  - `User.sprintStartedOn DATE`;
  - `User.sprintDays INT` (CHECK 1–365);
  - the `Sprint` table: `name` ≤ 80, `note` ≤ 280, `startedOn`/`endedOn` DATE, `days`, `report` JSONB, `data` JSONB, `requestId` unique per owner, CHECKs. `LATEST_MIGRATION` is updated.
- **`src/features/sprint/`:**
  - `domain.ts`: `sprintStatus`, `stretchLine`, `defaultSprintName`, `reportFacts`, `timeWords`, `RESET_WORD`, `SPRINT_LENGTHS`.
  - `service.ts`:
    - `stretchOf` sums the stretch from the records. It starts at the earliest of the last Start fresh, the streak's first day and the first week goal. Its counts and best streak come from `readStreak`.
    - `resetWorkspace` runs under `locked()`. It refuses without RESET and keeps the sprint once per request id, with the export taken inside the transaction (`exportOwnerData` gained a `client` argument). Then `wipeActivity` runs, problems, items and learning topics go back to zero, and the sprint fields are set. Finally today is planned again from the routines, with its passed times cancelled as `Deleted`.
    - Also: `setSprintDays`, `keepGoing`, `deleteSprint`.
  - `actions.ts`: `startFreshAction` redirects to `/today` after `runAction`. Also `sprintLengthAction`, `keepGoingAction`, `deleteSprintAction`.
  - `page-data.ts`, `report-html.ts` (escaped, no script), `start-fresh-form.tsx`, `length-choice.tsx`, `home.tsx`, `sections.tsx`, `delete-form.tsx`.
- **Google:** sync only counts an orphan event. So Start fresh queues the event ids of the deleted goals in Silsila's own calendar on `CalendarConnection.pendingEventDeletes`, in the same transaction. Every sync pass (`drainDeletes` in `calendar/sync.ts`, up to 100 a pass) deletes them and keeps only those that failed. `syncSoon` starts a pass right after the response, and cron catches whatever is left.
- **Routes:** `/sprints/[id]` is outside `progress/` on purpose, because `progress/loading.tsx` would turn its 404 into a 200. Also `/api/sprints/[id]/report` and `/api/sprints/[id]/data`, owner-scoped (a missing sprint is a 404).
- **Export:** it now includes `sprints` (summaries only) and the user's `sprintStartedOn` and `sprintDays`.
- **SQL scripts:** `reset-owner-data.sql` and `fresh-start.sql` also delete `StreakRepair` and `Sprint` and clear the sprint fields. `StreakRepair` was left behind before; the audit of 2026-12-12 noted it.

## 4. Tests

- **New:**
  - `tests/sprint-domain.test.ts` (7);
  - `tests/sprint-database.test.ts` (6): the stretch's sums; the RESET refusal; the sprint kept once with its export; activity at zero; roadmap items, problems and routines kept and back to zero; today replanned; another owner untouched; delete only by the owner; a length chosen before any reset.
- **Extended:**
  - `reset-script.test.ts`: the two new tables in its list and fixture;
  - `progress-page.test.ts`: the Sprints section;
  - e2e: a new last journey (Start fresh → kept → Day 1 of 7 → the sprint's page, axe and phone width, the report), and `/sprints/no-such-sprint` in the 404 journey.

## 5. The audit (two independent reviewers, 2026-12-12)

A security reviewer found nothing High or Medium. A QA reviewer found nothing High. Fixed, each with a test:

- **An Undo handed out before Start fresh** could bring back part of the cleared stretch for up to 15 minutes. Now `markFresh` (`server/undo-seal.ts`) records the press, and `claimUndo` refuses:
  - a seal issued before the press;
  - any unsealed Undo within 15 minutes of it.
  - `undoAction` passes the owner. The record is in-process, like the seal key.
- **The same press delivered twice** now does nothing (`User.freshRequestId`, added to this migration before it reached any database). A stretch with nothing in it is never kept (a second tab's Save).
- **Reminders sent twice after a reset:** today's sent notifications stay (their dedupe keys), and so do the owner's own reminders still to ring. A routine time already begun at the press is not planned again, so no "late" push comes for it.
- **A length chosen later ended the sprint at once:** `setSprintDays` now counts from today when the old start with that length would already be over. The Settings row shows "Day 3 of 7 · from 10 Dec".
- **A carried goal was counted in every week it went through.** It now counts once. Rounds count only those held, not those ahead or cancelled.
- **The dialog wording:** it now names the Target, notes, reminders and a running session as cleared, and your own reminders and Rumi's memory as kept.
- **Focus:** it moves to each step's heading, and to the RESET box on the last step. Lowercase "reset" gets the hint "Type it in capitals".
- **Settings' stretch line** is a memoized snapshot (ADR-017).

Left as they are, by choice:

- **A calendar sync running at the very moment of a reset** can still leave an orphan event. Sync counts orphans and never deletes them; deleting Silsila-tagged orphans in sync would also clear the old test events on the owner's list. That is a later decision for the owner.
- **The default name counts the kept sprints**, so after a delete a name can repeat. The owner can type any name.
- **Problem notes, revision cards and the learning subject in study** stay, as owner text and content.

### The final audit before the push (two more independent agents)

A code reviewer found no High issues. Fixed:

- **(Medium) A missed Google delete stayed forever.** Deletes are now queued on the connection and every sync tries them again (above). A test fails one delete and checks it goes on the next pass.
- **(Medium) Sprint length after it ran out.** Any choice now counts from today, even the same length pressed again. Before, day 10 of a 7-day sprint with 14 chosen read "Day 10 of 14".
- **(Low) Overlapping sprints.** A stretch never begins before the last Start fresh (`User.freshOn`). Work logged for an earlier day no longer makes two kept sprints overlap.
- **(Low) The note under the RESET box.** "This can't be undone…" is now a normal sentence above it, not a muted paragraph under the form.
- **(Low) Missing tests:** the report's escaping, and both cases above.

Left as noted:

- **The first screen after Start fresh** shows again only when no routine plans today, which is the rule for a new workspace.
- **A Target's attached resources** go with it.
- **The learning subject's status** stays (Learn opens by URL only).
- **Settings reads the stretch** as a three-minute snapshot. **The reset transaction** (stretch, export, wipe) should be timed once against a production-sized copy.
- **The operator SQL scripts** (`fresh-start.sql`, `reset-owner-data.sql`) now delete kept sprints too.

### The hands-on tester (an independent agent that ran the app on its own database)

Fixed:

- **(Medium) The end card did not open the panel.** "Save and start fresh" now goes to `/settings#start-fresh`, which opens it.
- **(Medium) A Target or a note alone read "Nothing recorded yet"** and could not be kept, though Start fresh deletes them. `emptyStretch` now counts Targets, notes (`SprintReport.notes`), rounds and problems.
- **(Low) The stretch's start** now also covers the first application, note, Target and held round.
- **(Low) The name and note** stay typed when the choice changes.
- **(Low) Delete sprint** lands on Progress with "Sprint deleted.".
- **(Low) The downloads' file names** carry the sprint's id, so two sprints kept on one day do not overwrite each other.

Left as they are: today's sent reminders stay in the bell (their dedupe keys), and roadmap revision cards stay (roadmap content).

### The sprint's page as bubbles (the owner's ask, 2026-12-12)

- **Each fact is a round bubble** with its own soft colour, the same for that fact in every sprint. The nine colours are the `--bubble-*` tokens in light and dark (`design-tokens.css`, `design-tokens.json`); the fill is that colour mixed into the surface.
- **How well a fact went** shows in its size, ring and glow (`reportBubbles`, `BubbleTone` in `sprint/domain.ts`), never in a red.
- **They sit in a zigzag** and float at their own pace, with a slowly turning ring (`bubble-float` in `globals.css`). Everything is still under reduced motion.
- **Phone:** three to a row.

## 6. Gate

See section 8.

## 7. Owner's steps

1. **Before the merge:** back up production, verify the backup, then apply the migration (the usual commands, with `$PROD_URL`).
2. **After the deploy:** Settings → Data → Start fresh. Read the stretch line, choose Save, type RESET. Then check:
   - Home opens fresh;
   - Progress → Sprints shows the sprint;
   - the report downloads;
   - the Silsila Google calendar has no events left for the old goals.

## 8. Results

- **Static checks:** prisma format, lint (0 errors), Prettier, typecheck and knip are all clean.
- **`test:ci`:** 226 files, 1,429 tests (after every fix above).
- **Build:** OK. Docs check OK. `git diff --check` is clean.
- **e2e:** 37 of 37 in Chromium, Firefox and WebKit.
  - "Rumi adds an application, and Undo removes it" raced in WebKit: the page settled its `?c=` address after Undo while the journey already navigated. The journey now waits for that address and for the network to go quiet. WebKit then passed twice in a row.
  - Chromium's one-off failure of the application journey in the first gate did not come back in four later runs.
- **Migration:** a clean deploy on a fresh database; an upgrade from `20261212000000_practice_phase_marks` with data in it; no drift; the CHECK refuses a length of 400; seed run twice and `verify-seed` passes.
- **Browser at 1280×800 and 390:** the Settings rows; the panel's three steps (focus moves, the lowercase hint shows, the button stays off until RESET); Home's "Day 1 of 7"; and the sprint's page. No overflow and no console errors.
  - The keep/no-keep boxes drew their radio at full width; fixed.
