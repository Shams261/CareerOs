# WI-155 handoff: a minimal Practice, to the owner's brief

Date: 2026-12-06. Migration `20261207000000_pattern_completion`. Branch `feat/wi-155-practice-minimal`, cut from `main` at `c9728b6` (WI-154 included). Decision record: [ADR-038](architecture/decisions.md#adr-038--practice-as-the-owner-studies-a-current-study-solved-as-any-attempt-a-ladder-the-owner-sets).

## 1. Why

Three independent auditors reviewed Practice on 2026-12-06 (product 6/10, architecture 7/10, UI/UX 6/10; `output/review-4/final/Silsila-Practice-Audit.pdf`). WI-155's first version answered them: phases as sections, a lesson checklist, a problem led by "How did it go?", a ladder that held a missed step for a day, Revise again, and a Next that followed the latest attempt.

The owner walked through that version on the evening of 2026-12-06 and wrote a brief that changes several of its decisions. This handoff describes the build to that brief. The first version was never merged; ADR-038 is rewritten in place.

## 2. The owner's twelve items, as built

| #   | Item                 | Built                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| --- | -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Header               | Unchanged: Practice, Add a problem, ⋯ (Pattern quiz, Topics).                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 2   | The banner           | `StudyBanner`: "Current study", or "Let's start" until the owner presses Start on a pattern; "Essentials › Arrays & Hashing · 9 of 17 solved" (Foundations: "0 of 14 done"); "Next: …" with the length select and Start (`StartTarget`, Focus). The pattern is `currentDsaTopicId`, else the first in curriculum order not complete (Foundations for a new person). "N revisions due today →" under it opens the due panel. A running or paused session still shows its card with Resume. |
| 3   | Phases               | Three sections, bold headings, one open (`?phase=`); the open one is tinted `primary-soft` with a `primary` bar at its left and its patterns sit on a white card inside it. No pattern opens by itself: the one the owner opens is written to `?p=` and stays open across actions, Back and the problem page's "← Practice".                                                                                                                                                              |
| 4   | Pattern row          | Name (bold when current) and "X of Y solved" / "X of 14 done"; Start (makes it current, no timer) and Mark complete. Complete: "Done ✓", meta ink, Not done. Works on every pattern, Foundations included. Open: only its problems; Foundations only its lessons, each linking to its lesson page. "Learn: …" and "Work on this pattern" are gone.                                                                                                                                        |
| 5   | Problem grid         | Five fixed columns in every row: name, difficulty, "Solved" or blank, the revision state ("1st revision done", "2nd revision done", "All revisions done", or "Revision 1 due" in the warning tone), ↗. On a phone the name takes its own line and the three facts keep their columns. No Solid/Okay/Shaky, Revise today, Revise again or Not tried.                                                                                                                                       |
| 6   | Problem page order   | Eyebrow and title; [length][Start], Open on LeetCode, ⋯; How did it go? (three buttons, always shown; Add details holds the minutes only); Notes ("What I learned", saved to `DsaProblem.notes`); Revisions (three rows: "Revision 1", `weekdayDate`, a select Not completed / Completed; before the first solve "Revision dates start when you solve it.").                                                                                                                              |
| 7   | ⋯                    | Exactly: Copy the study prompt, Ask Rumi (one item: explain before a first attempt, grill after), Add to this week (one plain item), Edit, Delete (with its confirmation; a problem from the curriculum is still hidden, not deleted, because an import would bring it back).                                                                                                                                                                                                             |
| 8   | Removed              | History (the ladder card and the attempt list), the facts line, "Next to revise", Set a time, Revised without solving, Change revision date, Hide.                                                                                                                                                                                                                                                                                                                                        |
| 9   | Solved = any attempt | `attemptsCount > 0` in `practiceWorkspace`, the phases, the banner, Rumi's `getPractice` (`phases.*.solved`) and Progress (problems attempted this week, "solved"). Week goals to solve on one's own keep their `YES` rule.                                                                                                                                                                                                                                                               |
| 10  | A manual ladder      | The first attempt starts it; +3, +7, +14; no later attempt moves or completes it. `setRevisionStep` (through `revisionStepAction`, `runAction`, owner lock, looked up under the owner's id) sets any step either way, records no attempt and touches no session. Due = a step on or before today, not completed: `revisionIsDue`, `dueQueue`, `dueWhere`, read by Practice, the bell, `DSA_REVISION`, the command bar, Rumi (tools and noticed) and the weekly review.                    |
| 11  | Pattern completion   | `PatternCompletion { userId, topicId, completedAt, @@id([userId, topicId]) }`, both relations cascading; `setPatternComplete` (upsert or delete) through `patternCompleteAction`. It changes no problem, attempt or lesson.                                                                                                                                                                                                                                                               |
| 12  | The banner's next    | `currentStudy` in `workspace.ts`: the first problem in curriculum order with no attempt; for a pattern of lessons alone the first lesson not done that is not a reading; with nothing left (or marked complete) the next pattern on offer with its own Start. `curriculumNext` and `nextAction` (Home, Rumi, the Goal page) use the same rule and the new due rule.                                                                                                                       |

## 3. Storage

- **The ladder: no migration.** `revisionStartedOn` as before. `revisionOutcomes` holds three slots of `"done"` or `""`. `revisionStage` is the number done. `nextRevisionAt` is the earliest step not completed, null when all are, so `@@index([userId, nextRevisionAt])` and its readers still work.
- **Older rows** with `"revised"` read as done and `"missed"` as not done, in the domain read (`stepsDone`). They are rewritten only by the owner's next change to that problem. `dueWhere` also matches `revisionOutcomes has "missed"`, because such a row's stored date can be a later step's.
- **"What I learned"** is the existing, editable `DsaProblem.notes`. Attempt notes are append-only, so they could not be edited. The imported curriculum wrote "LeetCode 217 · Companies (…): … · Core list (…)" into that field; `ownNote` shows the box empty over such a line, and the owner's words replace it. The Edit form no longer has Notes, and `saveProblem` leaves notes as they are when none are sent.
- **Pattern completion: a new table** (the topics are shared, so the mark cannot live on `DsaTopic`).

## 4. The migration and the owner's step

`20261207000000_pattern_completion` creates `PatternCompletion` with its primary key and two cascading foreign keys. It is additive: nothing is dropped or rewritten, so the release before it runs against the migrated database.

- `LATEST_MIGRATION` (`src/server/health.ts`) is updated.
- `src/server/export.ts` exports `dsa.patternCompletions`.
- `scripts/fresh-start.sql` and `scripts/reset-owner-data.sql` delete the table's rows. The fresh start also clears `revisionStartedOn` and `revisionOutcomes` now, which it did not before.

**Owner's step, before the merge:** take and verify a backup (`docs/engineering/backup-restore.md`), then `pnpm db:deploy` against production, then merge. Render's health check answers 503 until the migration is applied.

Schema gate, all passed on 2026-12-06:

- a clean `prisma migrate deploy` on a fresh database;
- `prisma migrate diff --exit-code` ("No difference detected");
- the upgrade from `20261206000000_any_person` with data (`tests/pattern-completion-migration.test.ts`: every row byte for byte, one mark per owner and pattern, both cascades);
- the seed run twice (`scripts/verify-seed.ts`: idempotent across all 28 domain tables).

## 5. Code

- **Rules:**
  - `src/features/dsa/domain.ts`: `startLadder`, `withStep`, `ladderState` (`steps` with `day`, `done`, `due`; `dueStep`), `revisionWord`, `revisionIsDue`, `dueWhere`, `ownNote`.
  - `workspace.ts`: `currentStudy`, `curriculumNext`, `dueQueue`; solved is any attempt.
  - `recommend.ts`: `nextAction` without Revise again.
  - `service.ts`: `setRevisionStep`, `saveProblemNotes`, `setPatternComplete`; `dsaSnapshot` returns `completed`; `recordAttemptIn` only starts a ladder.
  - `actions.ts`: `makeCurrentAction`, `patternCompleteAction`, `revisionStepAction`, `problemNotesAction`.
- **Screens:**
  - `/dsa`: `src/app/dsa/page.tsx`, `study-banner.tsx`, `phase-sections.tsx`, `pattern-groups.tsx`, `practice-view.ts` (`practiceView`, `openPhase`, `problemRow`).
  - `/dsa/[id]`: `[id]/page.tsx`, `problem-lead.tsx` (`HowDidItGo`, `WhatILearned`), `ladder.tsx` (`RevisionTable`), `rumi-items.tsx`.
  - The lesson page's back link carries `?p=`.
- **Readers moved to the one due rule:** `today/attention.tsx`, `notifications/service.ts`, `command/service.ts`, `agent/tools.ts`, `noticed/service.ts`, `review/domain.ts` (`dsaWeek.due` replaces `overdue` and `missed`), `review/service.ts` (`carryForward`), `quicklog/actions.ts` (the saved line), `streak/service.ts`, `progress/page.tsx`.
- **Removed:**
  - From `domain.ts`: `settleLadder`, `markRevised`, `revisesAgain`, `ladderLine`.
  - From `workspace.ts`: `workingPattern`, `reviseAgainQueue`.
  - From `recommend.ts`: `reviseNext`.
  - From `service.ts`: `settleRevisions(In)`, `scheduleRevision`, `startRevision`, `markRevised`.
  - From the screens: `RevisionForm`, `practiceFacts`, `statusWord`, the `solvedIndependently` loader and `dsa/classes.ts`.
  - The quick attempt's notes and mistake fields.
  - The `confidenceWord` re-export from `domain.ts`.
  - knip is clean.

## 6. Tests

- **Added:**
  - `tests/pattern-completion-migration.test.ts`: the upgrade.
  - `dsa-domain`: the manual ladder (days, any order, reversible, due without a slide or a miss, old outcomes read, `withStep` errors) and `ownNote`.
  - `practice-rules`: the current study (a new person gets Foundations, Start makes a pattern current, a complete pattern is skipped, the next pattern is offered, `skip`), the recommendation with the new due rule, one due queue with old "missed" rows.
  - `practice-view`: the grid's view model and the pattern rows.
  - `dsa-database`: the ladder on attempts, `setRevisionStep` (owner-only, reversible, no attempt or session), an old row read and rewritten only by the owner, pattern completion (complete, undo, idempotent, owner scoping, no other record changed, in the export), Start making the current study, What I learned.
  - `practice-security`: scoping of `setRevisionStep`, `saveProblemNotes` and `setPatternComplete`, the step range, a double press.
  - `reset-script` and `fresh-start-script`: the new table and the cleared ladder fields.
- **Changed, because the owner's brief changed the behaviour:**
  - `dsa-domain`: the slide, missed and Revise again cases became the manual ladder.
  - `dsa-database`: the old ladder cases were replaced. The deduplication case now expects three empty slots. The reminder case now reminds every day until a step is completed, and stays quiet once it is.
  - `practice-workspace`: solved is any attempt; the `missed` filter became `solved`; a passed step is due; the next action moved to `currentStudy`.
  - `practice-recommend`: the workspace no longer takes `solved`.
  - `practice-rules` and `practice-view`: rewritten for the current study and the grid. The first version's slide, Revise again, latest-attempt Next and `reviseNext` cases are gone with those rules.
  - `practice-security`: "settles only my own lapsed steps" became the scoping of the owner's marks, and Mark revised became the status select.
  - `review-domain` and `review-database`: `overdue` and `missed` became `due`; the carry-forward list holds every due problem.
  - `simpler-ui-domain`: Find a problem's filter words no longer include the confidence.
  - `quicklog-database`: the first version's notes and mistake case was dropped; `problemPage` takes no clock.
- **e2e** (`e2e/journeys.spec.ts`): the Practice, curriculum and Version 2 journeys follow the new screens and still check:
  - the phases and their counts, a pattern opened from the keyboard, Find a problem, the phase in the address, Foundations' lessons, the owner's own problems;
  - an old lesson or question bookmark, How did it go?, Start and Focus, pause and resume;
  - the study prompt and Add to this week through ⋯, the week goal met, Progress's "solved".

  New checks:
  - the revision select changes the status and survives a reload;
  - What I learned is saved;
  - Start on a pattern changes the banner and keeps the pattern open in `?p=`;
  - Mark complete shows "Done ✓" and offers the next pattern, and Not done undoes it.

## 7. Verification (2026-12-06)

| Gate                                                             | Result                                                                                                                |
| ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `prisma format`, `pnpm lint`, `pnpm typecheck`, `pnpm exec knip` | Pass. Lint has 0 errors; its 44 warnings are unused `cn` imports from the Tailwind move and are older than this item. |
| `pnpm test:ci` on `silsila_test_wi149`                           | 188 files, 1106 tests passed                                                                                          |
| `pnpm build`                                                     | Pass                                                                                                                  |
| `pnpm test:e2e`, `test:e2e:safari`, `test:e2e:firefox`           | 27, 27 and 27 passed                                                                                                  |
| `pnpm docs:check`, `git diff --check`                            | Pass                                                                                                                  |

**Screenshots** are in `output/review-4/wi155b/shots/` at 1280 × 800 and 390 × 844, taken on a clone of `silsila_prac_tpl_e2e`. Every one has axe clean, no horizontal overflow and no page or console error:

- `01` the banner before any Start ("Let's start", Foundations);
- `02` Essentials with Arrays & Hashing open;
- `03` after Start on Two Pointers;
- `04` Arrays & Hashing marked complete;
- `05` a problem before a solve;
- `06` the same problem after a solve, with its revision table.

Looking at them, I fixed three things:

- "Mark complete" wrapped;
- the counts moved when Start was absent (both controls now sit in fixed slots);
- the revision select's text was clipped, and the date wrapped on a phone.

## 8. Left

- The clone's practised problems from before WI-155 show many revisions due at once ("24 revisions due today"): old "missed" steps now read as not completed. Production will show the same for any step that was settled as missed. That is the owner's rule; Completed on each clears it.
- The confidence (Shaky, Okay, Solid) is still saved with each answer and read by Rumi and the weekly review, but Practice no longer shows it.
- A complete pattern can still be opened by pressing it. It never opens by itself.
- `next dev --webpack` fails on this repository (`instrumentation.ts` pulls `pg` into the browser bundle); plain `next dev` works. This is older than this item.
- The Roadmap page's lesson cards are unchanged until their own review. WI-156 deletes what WI-152 and WI-153 hid, after two weeks of use.
