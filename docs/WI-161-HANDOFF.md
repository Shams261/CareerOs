# WI-161 handoff: the Jobs redesign

Date: 2026-12-07. No migration. Branch `feat/wi-161-jobs`, cut from `main` at `a9dae5a` (WI-160 merged). ADR-041.

## 1. Why

The Jobs review of 2026-12-07 (`output/review-7/final/report.html`, letters Q to Z; `pm/`, `arch/`, `ux/report.md`) found that Jobs answered "what stage is each application in?" when the owner asks "what do I do next?". WI-160 fixed its data faults (A to P). The owner then took six decisions:

1. One "Your move" list by urgency, the offer in it; the funnel moves to Progress (only while Jobs is on).
2. Five stages with one control; the six interview stages show as "Interviewing" (display only, no migration).
3. "How did it go?" with Through, Waiting and Not through: one press sets the result, the stage and the next step.
4. A step due today and an offer's deadline are rows in Home's and Goal's day list, with Done; not week goals, not counted for the streak.
5. Interview formats removed.
6. One Prepare, on the next interview only; Debrief only on the latest interview with no notes.

## 2. The letters, as built

| Letter | Built                                                                                                                                                                                                                                                                                                                                        |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Q      | One rule, `applicationMove`, with a `kind` for its one button. The row, the application's card and the bell say an ended interview the same way ("Coding ended"). When an interview leads, the card shows the owner's own step as a second line, with its own Done.                                                                          |
| R      | How did it go? always sets the next dated step (Through: "Book the next round" in 3 days, your move; Waiting: "Hear back after <round>" in 5 days, their move). A company step whose date has passed becomes the owner's move (kind `step`, in Your move). Done on a step leaves the owner's move without a step: the row asks "Set a step". |
| S      | `/jobs`: the title in the header's band with Add application, one facts line ("12 active · 7 interviews ahead · 1 offer"), a live search above 8 applications, Your move, Waiting on them, and "Closed · N" as a link. The rail, the weekly facts line, the view tabs, the filter form, More and "Next job search goal" are gone.            |
| T      | The application page: the company in the header's band, the role and the stage under it, the next step, the interviews still to come (open, with prep), then "Earlier" as one line each with the answer read from the history ("12 Nov · System design · Through"); notes behind ›.                                                          |
| U      | `JobSteps` on Home (today's and the late ones) and on each day of Goal (that day's, an offer's answer on its day), each with Done.                                                                                                                                                                                                           |
| V      | `StageMenu`: one button with the stage in words ("Interviewing", "Closed · Rejected") and its menu; thin dots for Saved → Applied → Interviewing → Offer.                                                                                                                                                                                    |
| W      | `AnswerButtons` on the card and on any other interview that ended; Cancelled and No-show in the round's ⋯; Notes in its panel.                                                                                                                                                                                                               |
| X      | "Done" for Mark done, "Goal on Tue 8 Dec" and "Add as a goal" for the schedule words, "Next step" for next action, "Their move" for waiting on company, sentence-case "Ended", teal-ruled headings, the timeline in the five stages' words.                                                                                                  |
| Y      | The offer's step is the card's "Offer" with Done. A separate Accept / Decline card was not built: Decline is Closed: withdrawn in the stage menu.                                                                                                                                                                                            |
| Z      | One Prepare (the next interview's), Debrief only on the latest finished interview without notes, the formats card and `FormatsForm` deleted (the formats' data and services stay: Rumi's prep and the roadmap mix read them).                                                                                                                |

## 3. Code

- `src/features/jobs/domain.ts`: `shownStages`, `shownStage`, `stageWords`, `stageChoices`; `answers`, `answerWords`, `answerInput`, `answerPlan`, `answerNote`, `roundOutcome`; `Move.kind`; `splitMoves`; `dayJobSteps`; `activityLine` in the five stages' words. `pipelineStages` is deleted and `views` is internal.
- `src/features/jobs/answer.ts`: `answerRound` and `undoAnswer` (`answerUndoInput`), both under the owner lock; `applications.ts` gives `restoreStageIn` (shared with `restoreStage`) and `followUpNote`.
- `actions.ts`: `answerAction`; `formatsAction` deleted. Undo kind `restore-answer` in `undo/service.ts`.
- `reads.ts`: `jobSteps`; `applicationDetail` reads each round's latest result note; `loadJobSnapshot` reads the rows and a closed count only (no weekly counts, no job-search block).
- New components: `stage-menu.tsx`, `answer-buttons.tsx`, `search.tsx`, `funnel-table.tsx`, `day-steps.tsx`; `components.tsx` is `MoveRow` and `ClosedRow`; `next-action.tsx` says Done and takes `small` and `broadcast`.
- Pages: `src/app/jobs/page.tsx` rewritten; `application/head.tsx`, `next-move.tsx`, `interviews.tsx` rewritten; `rail.tsx` keeps Details only; `formats-card.tsx` and `stage-row.tsx` deleted.
- Home: `todayPage.jobSteps`, rendered in the Agenda's untimed slot. Goal: `weekBoard`'s `alsoDays`, `GoalBoard`'s `renderDay`. Progress: `FunnelSection`. The bell: `attention/domain.ts` says "Coding ended".
- `classes.ts`: ten looks nothing used any more are deleted (`TODAY_UTIL`, `PRACTICE_FACTS`, `JOB_FACTS`, the four `PAGE_HEAD_*`, `RAIL_MAIN`, `RAIL_ITEM`, `RAIL_EMPTY`); `jobs/classes.ts` adds `LIST_HEADING`.

## 4. Tests

- New: `tests/jobs-wi161.test.ts` (8: the stages, the answers, the moves and the split, the day's steps) and `tests/jobs-wi161-database.test.ts` (6: Through and its Undo, Waiting keeping a newer step, Not through closing and its Undo, replay / second tab / future / closed / another owner refused, a running session refusing, the steps' reader).
- Changed, deliberately: `jobs-database.test.ts` (the weekly counts it read left the snapshot; it now checks the step reaches and leaves the day's steps), `jobs-wi160.test.ts` (the stage is `stage-menu.tsx`: still no select, no save on change), `progress-page.test.ts` (Job search is a section), `jobs-domain.test.ts` and `attention-domain.test.ts` ("Coding ended").
- e2e: the Jobs journey is "an application: How did it go?, its stage, its step on Home, the funnel on Progress"; the Rumi-button journey no longer expects a pose on `/jobs` (it sat in the rail that is gone).
- Gate: see section 6.

## 5. Owner steps

1. Look at the dev server (Jobs view database, `silsila_jobs_view_e2e`): `/jobs`, an application (Shopify, ecobee, Wave, Ada), Home and Goal.
2. Commit, push and merge when you are happy (no migration).

## 6. Gate

All green on 2026-12-07: `prettier`, `lint` (no warning in a changed file), `typecheck`, `knip`, `test:ci` (203 files, 1,237 tests), `build`, `test:e2e`, `test:e2e:safari` and `test:e2e:firefox` (27 of 27 each), `docs:check`, `git diff --check`. Checked by eye on a copy of the review's Jobs fixture at about 800px and at 390px: `/jobs`, Shopify, ecobee (Through and its Undo), Wave, Ada, Home and Goal with their job steps; no sideways scroll on a phone.

## 7. Decisions I took (say if any is wrong)

- Through sets "Book the next round" in 3 days as your move; Waiting sets "Hear back after <round>" in 5 days as their move. When that date passes, it comes back to Your move.
- "Interviewing" from the stage menu is stored as `RECRUITER_SCREEN` (the loop's first stage), so the funnel counts it as a screen.
- An offer has no Accept / Decline card: its step's Done and the stage menu's Closed: withdrawn cover it.
- The weekly facts ("3 applications · 1 technical …") left Jobs with the funnel's table; only the funnel went to Progress.
- Undoing an answer writes one more "Next step set" entry in the timeline (history stays append-only).

## 8. For WI-162

No page reads `filterApplications`, `upcomingInterviews`, `funnelRows`, `pagePrimary` or `weeklyJobSummary` any more; they stay with their tests until the delete. The formats' UI is gone, its data and services stay (Rumi's prep and the roadmap mix).

## 9. The owner's look (same evening)

The owner asked for more consistency, less of a page of written copy, and applications that read apart at a glance ("Stripe's second round and Shopify's first"). Walked as a user at 1280 and 390 first, then:

- **A card per application** (`MoveRow`, `ClosedRow`): the company's initial in a tile, the name, a tag for where it stands (`standing`: "Round 2" when the move is about a round, else the stage; `StandingTag`), the role on its own line, then the move with an icon by its kind (`MOVE_ICON`), its name and when ("System design · Tomorrow, 14:00"), and "5 days late" or "Today" as a tag instead of red words. Every button has the same width; the whole card answers to the company's link.
- **Rounds are numbered** (`roundNumbers`: by date, cancelled ones left out): the next step card, each interview still to come and each earlier one ("Round 1 · Recruiter screen · 14 Oct · Through", the answer as a coloured tag).
- **An interview's facts** are one line each with an icon (when, who, where, its goal); its note is a quiet quote; its prep says "Prep · 1 of 2 done". A prep row's label lost the form label's 14px margin.
- **The head** puts the role on its own line above where and when; the timeline is a narrow date column beside each line.
- **Home's job steps** show the company first and lateness as a tag.
- `tests/jobs-wi160.test.ts` (D) now reads the card: its words still have no column beside them; only the decorative chevron is hidden on a phone.

## 10. After the merge

`main`'s CI failed once on the Jobs journey (2026-12-08): Done on the last job step of a day took its list away, and with it the `job-steps` outlet inside it, so "Done." never showed (the branch's run had been faster than the refresh). The outlet now sits outside the list on Home and above the board on Goal (`fix/wi-161-step-outlet`).
