# WI-152 handoff: one shape (a Target, this week's goals, today's goals)

Date: 2026-12-04. Migration `20261204000000_week_goals` (additive). Branch `feat/wi-152-simple-shape`, cut from `main` at `392f9f2`. Nothing is pushed, merged or deployed, and production was not touched. Decision record: [ADR-036](architecture/decisions.md#adr-036--one-shape-a-target-this-weeks-goals-todays-goals).

## 1. Why

On 2026-12-04 the owner asked for the product to be judged as a product manager, a staff engineer and a lead designer would, and for the whiteboard plan to be applied so that any person (a school or college student, a developer, a shift worker) can use it. The audit rated the engineering 8.5 of 10 and the product 5: the first action of Today was below a phone's first screen, "week" meant five things, the time and the thing to study were recorded apart, and four goals competed. The owner approved the direction of `output/shape/Silsila-Keep-Remove.pdf` and then set the final requirements in a written brief. Where the two differ, the brief won (for one: no push on a day with nothing planned).

## 2. What changed

| Area             | Before                                                                                                    | Now                                                                                                                                                                                                                                                  |
| ---------------- | --------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Words and menu   | "Block", "Plan", "Goal" for the dated aim; Today, Plan, Roadmap, Practice, Progress, Jobs, Settings, Rumi | A planned block is a "goal"; the dated aim is the "Target"; Home, Goal, Practice, Progress, Roadmap, Jobs, Ask Rumi, Settings (phone bar: Home, Goal, Practice, Progress). Routes are unchanged                                                      |
| Adding a goal    | Title, kind, start and end; the kind defaulted to a study kind                                            | Only the words are required. Time, length, a number ("5 questions") and a kind are optional. "Add and start" begins it at once. A draft keeps title, kind and length together                                                                        |
| A goal's actions | Start on a block, a problem or a lesson; nothing for a goal in the owner's own words                      | The same Start, Done and Move on every goal. Start reaches one occurrence and one session however often it is pressed                                                                                                                                |
| Partial work     | Not possible                                                                                              | A counted goal logs units: two of five keeps it open, Move takes the rest to another day, today keeps what was done                                                                                                                                  |
| The week         | Five meanings; a review's priorities were their own list of five                                          | One list of seven on Goal, on Home's side and in the Weekly Review (the same rows). Add to a day, Carry or Drop when the week ends. A goal on three days counts once                                                                                 |
| Fulfilment       | Not tracked for a week                                                                                    | "Practise X": any attempt. "Solve X independently": an attempt solved alone. A roadmap item: marked done. Recorded when it happens; a later reopen or carry changes no earlier week                                                                  |
| The Target       | Four goals; Today showed the nearest date, which had passed                                               | One active Target by one rule for Today, Goal and Rumi: the owner's choice, else the nearest still to come, else an undated one. The card moved from Roadmap to Goal                                                                                 |
| Home             | Streak card, Now, Next in Practice, Today so far, End of the day, Needs attention, the setup card         | One header card (greeting, quotation, one streak, the day in a line), the week in one line, then one of four tops, the day's list, the week's goals beside it. Needs attention is behind a bell                                                      |
| Time that passed | "Up next" and "75 minutes left" could show for a morning block in the afternoon                           | "Planned time has passed" with Already done, Start a shorter session and Move. The page rechecks when the tab comes back                                                                                                                             |
| Reschedule       | Day behind More; no word on routines                                                                      | Day, start and length are shown at once; a routine's occurrence says the change is for this day only                                                                                                                                                 |
| Log what I did   | In More; always "ended now"                                                                               | A link under the day's list; "Ended at" takes the real end                                                                                                                                                                                           |
| Practice         | Next was always the first lesson not done; the page opened the last tab; 19 Copy topic buttons on a tab   | One recommendation: an unfinished session, today's planned item, due recall, the next lesson or problem. The page opens on that work's phase. Readings and the orientation guide never come due. The prompt stays on a problem's and a lesson's page |
| Reminders        | The wrap pushed every evening; two evening pushes were possible; five kinds had no switch                 | The plan and the wrap count the week's goals. Nothing on a day with nothing planned. One evening push at most, only when something planned has no record. Every reminder that is still on has a Turn off                                             |
| Progress         | Streak, sessions, bests, season                                                                           | This week's goals lead, with the earlier weeks as they were recorded. The Weekly Review link stays in the head                                                                                                                                       |
| The streak       | 25 minutes or a problem or lesson logged                                                                  | The same, and a day also counts with units logged on a goal or the owner's own goal finished that day                                                                                                                                                |

Rules kept: nothing completes or logs by itself; attempts and units are append-only; a session belongs to a block and actual time is never counted twice; the roadmap never writes to Practice; a push names no goal, company or note; the calendar sync and Undo work as before.

## 3. Data and the migration

`20261204000000_week_goals` only adds:

- `WeeklyPriority`: `weekStart`, `category`, `goalId`, `target`, `targetUnit`, `startCount`, `listed`, `day`, `durationMinutes`, `dsaProblemId`, `roadmapItemId`, `independent`, `settledAt`, `carriedFromId`; `reviewId` becomes optional. Existing rows get `weekStart` = their review's week + 7 days.
- A new table `WeekGoalEntry` (units logged on a goal).
- `TimeBlock.weekGoalId` and `User.activeGoalId`.
- Five CHECK constraints (one link at most, `weekStart` a Monday, `day` inside its week, counts not negative).

Nothing is dropped or renamed, so the release that is live today runs against the migrated database.

**Rollout (the owner, before the merge, as for WI-147 and WI-150):**

1. A backup of production and `pnpm db:restore:verify <file>` on it (`docs/engineering/backup-restore.md`).
2. `pnpm db:deploy` against production from the workstation. It takes well under a second on the present data (one small table is altered and backfilled).
3. Check `https://usesilsila.me/api/health` still answers with the old release, then push, wait for CI and merge. Render deploys `main`; its health check needs the migration to be there first.

**Rollback:**

- Code only: revert the merge. The old release ignores the new columns and the new table. Goals made in the meantime stay in the database; the old Weekly Review shows only the rows that have a `reviewId`.
- Schema, only if the columns themselves must go: restore the backup of step 1. There is no down migration, by the project's rule.

## 4. Decisions for the owner

These were taken to keep moving. Each is one line to change.

1. **Decided on 2026-12-04: Rumi reads the goals the owner added.** A goal typed with no kind is saved as `OTHER` (never silently DSA). Under ADR-024 Rumi saw such a goal only as "busy". The owner chose to let Rumi read it: a goal that is one of a week's goals or has no kind goes by name (`goalVisible`); a routine's block of another kind is still "busy". The privacy page and `docs/engineering/security.md` say so.
2. **The streak counts a logged goal.** Two maths questions logged with no timer count the day. Without this a person with no problems or lessons could never keep a streak by logging.
3. **"Offline" was read as "away from the app's timer".** Work done elsewhere is recorded afterwards with a count or with Log what I did and its end time. The app still needs a connection; a queue for writes made with no network is not built.
4. **Practice no longer remembers the last tab.** `/dsa` opens the phase of the recommended work. A phase in the address still wins.
5. **The evening wrap is quiet on most days.** It is still written to the inbox every evening; it is pushed only as a recovery. The older Study nudges evening recap follows the same rule.
6. **The menu says Home, the page's heading says Today.**
7. **The review's limit is seven, not five**, because its priorities and the week's goals are one list.

## 5. Hidden, not deleted (for WI-153)

No entry point since this item; the code and its tests stay:

- `src/features/noticed/rows.tsx`, `noticed/actions.ts` (Rumi noticed on Today) and `src/features/day-print/live.tsx` (the live rings). They are listed in `knip.json` so CI does not flag them.
- `weekProgress`, `headerLine` and `factsLine` in `src/features/today/home.ts` and `domain.ts` (the cheer line and the facts line): only their tests call them.
- `WEEKLY_MIX` and `weekPlan` (`src/features/roadmap/week.ts`): the fixed-mix "This week" panel left the Roadmap page.
- Gone for good in this item: `streak/card.tsx`, `today/now-next.tsx`, `today/week-card.tsx`, `today/sections/rail.tsx`, `dsa/copy-topic.tsx`, and the launcher's end-of-day and reconcile states.

## 6. Verification

| Check                               | Result                                                                                                                                                                                                                                                                                                                           |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm lint`, `pnpm typecheck`, knip | clean                                                                                                                                                                                                                                                                                                                            |
| `pnpm test:ci`                      | 177 files, 1011 tests (965 before this item)                                                                                                                                                                                                                                                                                     |
| `pnpm build`, `pnpm docs:check`     | clean                                                                                                                                                                                                                                                                                                                            |
| `git diff --check`                  | clean                                                                                                                                                                                                                                                                                                                            |
| Journeys                            | 27 of 27 in Chromium, WebKit and Firefox (25 before: two new, the others in the new words)                                                                                                                                                                                                                                       |
| Migration                           | every migration on a new database; `prisma migrate diff --exit-code`: no difference; the upgrade from `20261203000000_v2_streak` with rows in place (`tests/week-goals-migration.test.ts`); seed twice                                                                                                                           |
| Screenshots                         | desktop (1440 px) and phone (390 x 844) of the first screen, Home's four states and the Goal page, in `output/wi-152/shots/` (not committed; `output/wi-152/shots.spec.ts` makes them on a new database). On the phone the primary action ends at 620 to 746 px of 844 in every state, with no sideways scroll (`measures.json`) |

New tests: `week-goals-domain`, `week-goals-database` (the student's five questions, a simple goal, seven at most, Practise against Solve independently, one count for three days, Carry and Drop, a past day, another owner's ids, the active Target, one list with the Weekly Review, Practice's day), `week-goals-migration`, `goals-lead`, `home-goals` (the four states, the acknowledgement, what stays on a day), `practice-recommend`, and new cases in `rumi-reminders` and `rumi-reminders-database` (the week's count, the recovery push, a closed day).

Tests changed on purpose: expected strings where "block" became "goal" or "Goal" became "Target"; the review's limit (five to seven); the evening wrap's test now ends the session that was still running at 21:00 (a running session is no longer interrupted).

The release demo is one journey in `e2e/journeys.spec.ts` ("a student adds a goal with no target or roadmap, logs two of five, moves the rest and finishes it"): Today, the week's count and Progress are read after each step. The engineer's flow is at the end of the Practice journey: a scheduled problem becomes one of the week's goals, Practice recommends it as today's planned item, Start uses its place on today's list, and the attempt fulfils "Practise two sum".

Not checked: the installed app on the Android phone; a real lock screen; the Sunday branch of the student's journey (it is written, and runs only on a Sunday).

## 7. Remaining gaps

1. Commits are grouped by area and the gate was run on the branch's tip; a commit in the middle may not pass on its own (the copy change touches files of several areas).
2. Moving a goal that has a time uses the block's Reschedule panel (one occurrence); "Move" on a goal with no time moves the goal. The two could be one control.
3. A counted goal with a time has no count field on its row in the day's list; the count is on the goal at the top of Home, on Home's list of goals for any time, and on Goal.
4. Today's header counts a goal by its row on the day's list. A goal whose session ended with units still to log reads as not done, which is right, and shows in two places (its finished session under Earlier, and the goal itself).
5. Reminder kinds are still thirteen. This item changed when they push, not how many there are (WI-153).
6. Public sign-up, a first-run for a new person, the Practice and Jobs switches and deleting what section 5 lists are not built, by the brief.
7. The default curriculum bundle is still to be rebuilt and published (WI-148's open step); unchanged here.

## 8. Home redrawn after the owner's review (2026-12-04, branch `feat/wi-152-home-redraw`, no migration)

After WI-152 went live the owner called Home cluttered. Three designs were drawn by three independent designers (`output/home-samples/`), the owner chose the second with one idea of the third, and two independent audits plus a third reviewer's verdict (`output/home-audit/Silsila-Home-Audit.pdf`) were applied: thirteen of seventeen findings in full, three in part, one left by the owner's word (the Add a goal form). A last walk as a first-time user on an empty workspace (`output/wi-152/walk.spec.ts`) found six more defects, all fixed.

| Part               | Now                                                                                                                | Code                                                                                         |
| ------------------ | ------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| Header             | Day arrows, the date as the picker, the bell; no More menu                                                         | `today/header.tsx`, `today/date-pick.tsx`                                                    |
| Top                | Greeting and quotation on the canvas; one streak with its one line                                                 | `today/home-card.tsx` (`HomeHello`), `streak/line.tsx`                                       |
| The day            | One card: heading, count and "See my day"; the goal that is on or next as the first row; the other goals; the foot | `today/agenda.tsx` (`top`, `count`, `review`, `footer`, `heroBlockId`), `app/today/page.tsx` |
| A row shown large  | Its own row stays mounted but hidden, so its panel still opens                                                     | `schedule/block-row.tsx` (`hidden`)                                                          |
| Finishing          | "Done" everywhere; Done and Move on a passed goal; "Add time" in the row's menu                                    | `today/agenda.tsx`, `today/hero.tsx`, `schedule/forms.tsx` (`extra`)                         |
| Counted goal       | "I did [1] more · Save"                                                                                            | `quicklog/goal-controls.tsx`                                                                 |
| Acknowledgement    | One line inside the card                                                                                           | `today/done-banner.tsx`                                                                      |
| See my day         | Done and Left lists first; "Still open" goals with no time in Close the day                                        | `today/sections/day-panels.tsx` (`DayLists`, `OpenGoals`)                                    |
| Did something else | The old "Log what I did", one line of what it is, "Save as done"                                                   | `quicklog/log-form.tsx`, `command/service.ts`                                                |
| Beside the day     | This week, the Target, Notes; the week's list opens as a panel                                                     | `today/week-side.tsx`                                                                        |

Deleted: `setup/rail.tsx`, `setup/card.tsx`, `setup/actions.ts`, `nudges/off-card.tsx`, `nudges/off-card-dismiss.tsx`, `roadmap/summary.tsx` (the Activity chain), `today/live-summary.tsx`, and their styles. Settings now always lists the setup steps that are left.

Two form titles carry one plain line under them ("Something you still have to do.", "Finished work that was not on your list."): the owner's choice, an exception to "no explanatory paragraph under a form" for these two.

Checks: 1012 tests; 27 of 27 journeys in Chromium, WebKit and Firefox; at 390 px every state's primary action is on the first screen.

Left as it is: the very first screen of an empty workspace keeps its older design until the first goal exists (WI-153); Rumi's round button stays floating on a phone (Start no longer sits under it); the quotation stays on a phone; no "Was it one of these?" list in Did something else.

## 9. The bell (2026-12-04, branch `feat/wi-152-bell`, no migration)

The owner asked for a way to read or clear everything in the bell. An audit found that reminders and things to do were one list, Rumi's reminders never reached it, a reminder vanished after a day, and nothing could be cleared together.

- **Two lists** (`today/bell.ts`, pure; `today/attention.tsx`; `today/attention-rows.tsx`): Notifications are `bellNotifications` (`today/reads.ts`): every `NotificationLog` row due in the last seven days, read or not, sixty at most. To do is `attentionItems` with no reminders merged in.
- **Mark all read**: `readAllNotificationsAction` (`server/actions.ts`); a press on an unread row is the existing `readNotificationAction`.
- **Clear and Clear all**: `clearToDoAction` (`today/actions.ts`) keeps the cleared keys (`todoKey`: the item's id and its due time) in the cookie `silsila-bell-cleared` for a year, eighty at most. Nothing is recorded: the work is not marked done, and the same thing due again has a new key. It is per browser.
- **On every page**: `AttentionBell` reads its own owner and the day's interviews and is mounted in the layout beside the streak chip, behind its own Suspense and error boundary. It adds its reads (four memoized snapshots, the notifications and the day's interviews) to every page.
- Changed on purpose: `tests/today-reads-database.test.ts` held WI-145's rule that Rumi's lines stay off this list and that it is bounded at fifty; it now holds the new list (seven days, Rumi's included, sixty).

Checks: 1015 tests; 27 of 27 journeys in Chromium, WebKit and Firefox (the Practice journey now waits for its save before the next page, which the bell's snapshot read made necessary).

## 10. The Goal page redrawn (2026-12-05, branch `feat/wi-152-goal-page`, no migration)

The owner asked for the Home process on the Goal page: three agents each used the page as a person would and audited it alone, a fourth combined them (`output/goal-audit/`, not in the repository), and the owner took the combined design with three choices: a goal is for one day and is moved, a day may take a goal of its own when the week has seven, and a counted goal moves one press at a time.

- **One list** (`week/board.ts`, pure, `tests/week-board.test.ts`): `weekBoard` groups the week's goals under Today, each later day, Any day and Done, each goal once: under the day of its earliest open occurrence, else its own day, else Any day (with "was for" when that day passed). A planned row that is no goal's occurrence (a routine, an interview) is listed under its day; rows before today go to "Earlier this week".
- **The rows** (`quicklog/goal-board.tsx`, a server component): Done or "+1 done" (`FinishGoal`), Start on today's goals only ("Continue" when an occurrence of today is in progress), and one `MoreMenu`: Move to (`moveGoalAction` for a goal with a time, later days only; `weekGoalAction` `day` / `anyday` for one without), Set a time (`scheduleGoalAction`), Start now (`startGoalAction`), Remove.
- **One add box** (`quicklog/goal-add-bar.tsx`, `addBoardGoalAction`): no day is `addOwnGoal`; a day is `addDayGoal`, listed while the week has room and that day's alone when it has seven; a time needs a day.
- **The Target** (`roadmap/target-card.tsx`): `TargetLine` replaces `TargetCard`; `TargetsPanel` has "Make active" and "Use the nearest one instead"; `GoalForm` keeps role, category, status, priority and why behind `FormMore`.
- **The page** (`src/app/calendar/page.tsx`): header, `TargetLine`, the one section (heading count, add box, `WeekSuggestions`, `LastWeek`, `GoalBoard`, "Earlier this week", the "Every week" line), then "Prepare next week" and the two panels. `AddWeekGoal`, `addWeekGoalAction`, `src/components/date-jump.tsx` and their styles are deleted. Keys: `n` takes the add box, `r` opens Routines.
- **Shared, changed for every page:** `MoreMenu` scrolls its list into view when it opens (a phone's bar hid the foot of it) and stays open when a field in it is refused; a page shortcut that names a field focuses it; the routine form's weekday boxes wrap without the gap.
- **Journeys:** the schedule step of the practical-engineering journey takes the overlap on purpose when the form refuses it (run between 05:00 and 08:00 Toronto its 06:30 slot meets goals the earlier journeys started "now"). The move-card journey still depends on the hour around 00:40 Toronto; it is not changed here.

Checks: 1018 tests; 27 of 27 journeys in Chromium, WebKit and Firefox; knip, lint and the types are clean; the page was walked with a screenshot at each step at 1440px and 390px (every menu action pressed, no console error).

## 11. One header, and the owner's review of Home and Goal (2026-12-05, branch `feat/wi-152-header-and-fixes`, no migration)

The owner used Home and Goal and named five faults. Reviewer 1 verified each in the owner's signed-in browser (look only, nothing changed), reviewer 2 audited both screens without knowing them, reviewer 3 combined the two (`output/review-2/`, not in the repository). The owner took all three recommendations: a deleted routine takes its untouched goals from now on, a read notification leaves the bell at once, the streak lives only in the header; and asked for a day card larger than the mock-up.

- **The header** (`src/app/layout.tsx`, `.shell`, `.sidebar`, `.app-bar-in` in `app.css`): `<header class="app-bar">` is the second row of the shell's grid, sticky, with `StreakChip` and `AttentionBell`; its side room is `.app-bar-in` (48px, 96px when Rumi's button is on the right), the same on every page so the bell never moves. The sidebar is sticky at the full height and its head holds the logo and search only. On a phone the top strip (`.sidebar-head`) is fixed and the header is fixed over it; the sidebar keeps 64px for it. `html` has `scroll-padding-top` so a control reached by the keyboard is not left under the header. `BAR_TITLE` (`src/components/bar-title.ts`) pulls a page's own first row into the header's band from 1000px wide; Home's date row and Goal's title use it. `HideOnFocus` takes no room when empty (the menu jumped 35px after load); `HideOnToday` is deleted.
- **The streak:** `StreakChip` shows on Home too and carries the week's dots and "today counts" in its name. `StreakLine` became `StreakNotes` (`streak/line.tsx`): only the week-away Restart and the run that ended (ADR-035's "said once, with the way back"); nothing otherwise.
- **The bell:** `bellNotifications` (`today/reads.ts`) lists unread rows only; the section is "New", its button "Clear all" (`readAllNotificationsAction`, unchanged); the rows stay in the database and the export. `tests/today-reads-database.test.ts` holds the new rule.
- **Let go:** `recentFacts` counts `canLetGo` (yesterday's goals that are PLANNED, with no session and no interview, the same rule as `letGoDay`); `quietYesterday` needs one.
- **The day's card:** Home's grid is `minmax(0,1fr) 256px` from 1100px (`home-day` on the workspace; the content's right gutter is 48px there), the card's heading 1.4rem, the first row 2rem with taller buttons (`today/hero.tsx`, the launcher's wrapper in `src/app/today/page.tsx`). Measured at 1280x800: 640 by 552 (it was 516 by 336); at 1440: 800 wide.
- **Routines:** `deleteRoutine` (`schedule/editing.ts`, under the owner lock) deletes the routine and cancels its goals that are PLANNED, not changed for the day, with no session and still ahead; `deleteRoutineAction`; the row has `ConfirmDelete` (it gained `name` for a row's accessible name). `saveRoutine` keeps its `remove` option for its test, but no form sends it: the preview's confirm button never carried it, which is why a routine "came back". The panel has its own `FeedbackOutlet` (`routines`).
- **Close the day** opens on today at the later of the reminder's time and 17:00 (`closeDayOpen`).
- **Goal page:** earlier rows carry `dayName`; the status is left out when the meta starts with it; the fold and the add box name the week shown; `addBoardGoalAction` takes a time with "Any day" as today in the current week; the arrows sit around the week range; `TargetsPanel` shows one form (the active Target) and a line for each other.
- **Journeys:** `accessible()` scrolls to the top first: under a sticky header the target-size rule judged a control by the part the header hid. New steps: add and delete a routine; the header pill on Home.

Checks: 1020 tests; 27 of 27 journeys in Chromium, WebKit and Firefox; lint, types and knip clean; walked with screenshots at 1280x800, 1440x900 and 390x844 with no console error.

Left for later, from reviewer 2: the two meanings of "goal" on Home and Goal (a routine's row counts on Home, not in the week's count), dates written two ways (`weekdayDate` is month-first), job-seeker examples in the routine and Target forms (WI-153), the roadmap suggestions above the list on a phone. Owner's step: Settings → Reminders, move "Remind me to review my day" from 07:30 to the evening; the bell's 07:30 "Today is ready to review." comes from it.

## 12. Home and Goal, the final audit (2026-12-05, branch `fix/wi-152-home-goal-final`, no migration)

The owner named four faults (an overlap in "Earlier this week", the welcome band coming and going, the quotation, the day's card and the side facts). Three testers then worked alone, each on its own copy of the production build and its own disposable database, black-box (`output/review-3/`, not in the repository): a developer, a person who is not one, and an auditor. Scores before the fixes: Home 6, 5.5, 6; Goal 6, 5, 5. The owner asked for everything in the combined list (A to K).

- **The welcome** (`today/reads.ts` `everUsed`, `today/page-data.ts`): `firstRun` also needs a workspace with no `TimeBlock` and no `WeekGoal` ever; two reads, only on a day that is empty. `tests/today-reads-database.test.ts`.
- **The quotation** (`today/daily-line-card.tsx`, `today/home-card.tsx`): the per-browser switch is mirrored into a cookie of the same name (`silsila-daily-line`, "on" or "off", not httpOnly, set by the browser); `HomeHello` reads it and `QuoteLine` takes `initial`, so the first draw agrees. A browser that chose before the cookie existed shows the line once more, then tells the server.
- **The day's card** (`src/app/today/page.tsx`, `today/week-side.tsx`): with no goal in the week the workspace is one column and the three facts are a row under the card; with one they are the 256px column.
- **Menus** (`components/menu-room.ts` `opensUp`, `MoreMenu`, `execution/secondary-actions.tsx`): a list that would be cut off by a clipping ancestor or the screen opens above its button (`data-up`).
- **Remove** (`week/service.ts` `removeWeekGoal`): the goal's PLANNED times with no session become Deleted with their reminders read; a time with a session is kept. **Delete of a time** (`deletes/service.ts` `deleteBlockIn`): the owner's own goal goes with its last live time when no units are logged on it. Undo brings the time back as a goal of that day only.
- **Side panels** (`components/side-panel.tsx`): the opener is focused with `preventScroll` on closing (the header is sticky; focusing the bell threw the page to the top); a field that asked for focus (`autoFocus`) keeps it.
- **Goal's rows** (`quicklog/goal-board.tsx`, `src/app/calendar/page.tsx`): the compact rules hang on the row's own `li`, so the timeline rule is not drawn; earlier rows have a 118px (108px on a phone) first column; "Not recorded" is not said twice; a done row of the owner's own goal has a menu (Not done for an uncounted goal, Remove); Remove is always in the menu and a goal with logged work answers why it stays; a routine's days are read Monday first.
- **One count:** `DayLists` (`today/sections/day-panels.tsx`) follows `goalsToday` (a session on a counted goal with units left is not done; an untimed goal counts on its day or when done); `summaryLine` no longer counts goals; Goal's heading and Home's This week count every goal of the week (`weekFact`, used by the reminders, is unchanged).
- **A counted goal** (`quicklog/goals.ts` `finishGoal`): with units still left, a time that has not come and has no session stays PLANNED. Home's timed row has `FinishGoal` (`counted` on `Agenda`); an untimed counted goal keeps its buttons while units are left.
- **Words** (`schedule/forms.tsx`, `execution/focus.tsx`, `running.tsx`, `execution/service.ts`, `schedule/row.ts`, `schedule/domain.ts`): Done, Start, Remove, Not done; "Cancel goal" left the row's menu (the action remains for Rumi and Close the day); the launcher has Start, Done.
- **Header** (`today/header.tsx`, `today/date-pick.tsx`, the Goal page): "Past day" / "Upcoming day" follow the arrows; the date and the week range have a fixed room.
- **Dates** (`src/lib/time.ts` and every `formatInTimeZone` pattern): day first, no comma after the weekday ("Sat 5 Dec", "5 Dec", "Saturday, 5 December"). Reminder and notification texts follow, since they use the same helpers.
- **Smaller:** `ReviewForm` under "See my day" only once the day can be closed, on a past day or when reviewed; `routineInput` refuses a length over twelve hours; phone tap sizes on the header arrows, the row's ⋯, the details arrow and the banner's Dismiss.
- **Styles:** everything this round added is Tailwind on the element; `app.css` is unchanged.

Not done, and why: the acknowledgement after a goal still lasts ten minutes (`BANNER_MINUTES`; `tests/home-goals.test.ts` holds that rule) and the action's own "Done." still shows once beside it; Home's content is 48px wider on the right than the header's bell (the owner's larger card of section 11); the eighth goal of a week is no longer left out of the count, but the add box still says nothing when "Any day" leaves its menu. Programmer words for a person who is not one (DSA, System design) are WI-153.

Checks: 1021 tests; 27 of 27 journeys in Chromium, WebKit and Firefox; lint, types and knip clean; walked at 1280x800 and 390x844 with no console error.
