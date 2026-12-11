# WI-163 handoff: the dead code deleted

Date: 2026-12-11. No migration. Branch `chore/wi-163-delete-dead-code`, cut from `main` at `1d76ee7` (WI-165 live). Not committed.

## 1. Why

WI-152 and WI-153 hid features instead of deleting them, and WI-157, WI-161 and WI-165 each left rules that only their tests still called. The owner asked for the delete on 2026-12-11 and set two limits:

1. **Dead code only.** What still opens by its address stays whole, menu or not: Look Back, Day Print, Pattern quiz, Learn, Weekly review. No page changes.
2. **The database is not touched.** No migration; `prisma/schema.prisma`, the export, the seed and the SQL scripts are unchanged. Columns nobody reads (`User.weeklyTarget`, `User.rumiReminders`, `NotificationPreference.timezone`) stay, with the code that writes them.

## 2. How dead was decided

A second knip configuration with the tests taken out of the entry points listed what only tests reached: five files and 198 exports. Most of the 198 are alive (a helper used in its own file and exported for a test, or a constant a test pins). An export was deleted only when nothing in `src/`, `scripts/`, `e2e/` or `prisma/` used it, its own file included; the rounds were repeated until none found anything new. The work was done by a delegated agent under those rules and then checked: the diff's reach (below), the claim behind each deletion that touched Home, the cases left in the rewritten tests, and every gate rerun with the three browsers.

## 3. What went

93 files changed, 9,599 lines removed (5,450 in `src/`, 4,145 in `tests/`). Twenty files deleted outright.

- **Rumi noticed** (`src/features/noticed/`, whole). Its rows and action had no entry point since WI-152; `noticedFor` was still called by Home as a preload nothing read. `NoticedAnswer` rows and their place in the export stay.
- **Study nudges.** `nudges/forms.tsx`, `card.tsx`, `actions.ts`; in `service.ts` the sender `processStudyNudges` and what only it or the card used (`todaysNudge`, `nudgeFeedback`, `saveNudgeSetting`, `setLineLanguage`, `pauseNudges`); in `domain.ts` the due rules, the bodies, the fixed lines and the form's input. Kept, because the reminder job, Settings and Close the day read them: `DEFAULT_NUDGES`, `inQuietHours`, `nudgeSetting`, `closeNudges`, the rest day, presence, `learn-service.ts`.
- **Home.** The nudge card and its read: it matched only keys the deleted sender wrote (`…:study:<day>` and `…:STUDY_BLOCK:<block>:<day>`); the reminder job's rows are keyed `rumi-plan`, `rumi-wrap` and `rumi-<kind>-<block>:<instant>`, so the card could not show since WI-153. The setup and noticed preloads went with their features. `today/home.ts` (the cheer line and the week's progress line) and `today/domain.ts`'s `attentionPage`, `factsLine`, `nextSlot`, `planCountLine`.
- **The setup steps** (`src/features/setup/`, whole): the card left Settings in WI-165 and Home earlier.
- **Weekly review.** The loaders and writers of the old step-by-step review that no page reads since WI-157 (`weekReview`, `reviewHistory`, `nextWeekContext`, `plannedDays`, `carryForward`, `completeReview`, `movePriority`, `setPriorityDone`, `saveWeeklyReminder`) and the summaries only they used. `/review` reads `reviewWeekPage`, which stays with `reviewOf`, `saveReview`, `keepWeekSummary`, `addPriority`, `removePriority`, `prepareNextWeek`, `weeklyReviewOpen`.
- **Jobs.** `filterApplications`, `upcomingInterviews`, `funnelRows`, `pagePrimary`, `weeklyJobSummary` (ADR-041 named them), and the interview-format material no page shows since WI-161 (`loopPractice`, `formatItems`, the material table).
- **Roadmap.** `weekPlan`, `chainDays`, `weekMix`, `planQuestion` and the week-item helpers the redrawn row no longer calls. `WEEKLY_MIX` stays: Rumi's week draft reads it.
- **Retired reminders' rules:** `reviewReminderDue`, `blockReminderDue`, `DAILY_REVIEW_TEXT`, `overdueText`, `weeklyReminderDue`, `lineStats`.
- **Single helpers:** `day-print/live.tsx`, `dayProgress`, `executionLabel`, `blockFacts`, `weekGroups`, `problemNoteLine`, `chooseView`, `viewOfTarget`, `horizonLabel`, `blockSummary`, `inWindow`, `openPanelAfterNavigation`, `railRepeatsList`, `moveWeekGoal`, `kindName`.
- `knip.json` lost the four entries that kept deleted files quiet; `curriculum/actions.ts` stays listed.

The full list, export by export, is in `output/wi163-deleted-list.md` (not in git).

## 4. What stayed, on purpose

- **`writeRumiLines`** (the process route). It can write nothing now (only the deleted sender marked a row pending), but removing it changes the cron route's answer and reaches into Rumi's line engine and the push job's wait. Left for a decision.
- **`learnNudgeTimes`** (the daily job): it still writes learned times nobody reads.
- **`closeNudges`:** Close the day and the rest day call it; it matches no row a job creates now.
- **`restoreCurriculumAction`:** no button since WI-165; the owner has not said whether it returns on Roadmap.
- **`learningSuggestions`:** only its test reaches it, but Learn stays whole.
- Exports only a test reaches that belong to live code (Rumi's registry and write rules, `LATEST_MIGRATION`, the quotations, `weekHistory`, `roadmapDetail`, `recordAttempt`, and the like).
- Push still opens `/today#study-nudge` for the study reminder kinds; the anchor was the card's and now names nothing (it never showed for those rows). The page opens at its top.

## 5. Tests

- 216 files and 1,382 tests became 207 and 1,263. Nine files tested only deleted code and are gone: `coach-domain`, `noticed-domain`, `review-summary`, `setup-domain`, `setup-database`, `today-home`, `ui-fixes-domain`, `week-mix-domain`, `week-plan-database`.
- Twenty-five files lost only the cases of deleted code.
- Fourteen files keep live cases whose set-up called deleted code; the set-up now writes its rows directly or calls the live function of the same effect (`setWeekGoalDone` for the `setPriorityDone` alias, a preference row for `saveWeeklyReminder`, a pending row for the sender's). The ones to read if a doubt arises: `nudges-database` (five live cases of eight: the in-app row, the rest day with Undo, the retired reminders, the moved block, presence), `coach-database` (the retired reminders and the five line-writer cases of nine), `review-database`, `review-security`, `progress-bugs-database`.
- `tests/boundaries.test.ts`: two pairs that no longer exist left the list (`agent ↔ nudges`, `jobs ↔ roadmap`); nothing was added.
- `e2e/journeys.spec.ts` is unchanged.

## 6. Gates

Run by the main session on 2026-12-11 after the agent's own run, on disposable databases only.

- `tsc --noEmit`, `knip`, `pnpm docs:check`, `git diff --check`: clean. `pnpm lint`: 0 errors (24 warnings, all older; two fewer than before).
- `pnpm test:ci` on `silsila_test_wi149`: 207 files, 1,263 tests passed.
- `pnpm build`: passed.
- `pnpm test:e2e`, `test:e2e:safari`, `test:e2e:firefox`: 35 of 35 in each, with the journeys unchanged.

Not run: nothing on the personal or production database.
