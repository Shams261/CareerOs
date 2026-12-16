# WI-182 handoff: Done only once a goal's time is over, and Adjust time

Live since 2026-12-16: merged as `17943cb`, Render's deploy `success`. Branch `feat/wi-182-done-at-end`. No migration.

## 1. The owner's report (2026-12-16)

- With a session running, the launcher's Done finished the goal at once: Start, then Done ten seconds later, completed a ninety-minute goal.
- WI-180 had opened Done "once its time is over, or once a session ran"; the owner chose that option on 2026-12-15 and, using it, asked for the stricter rule.
- The owner's rule now: Done opens when the goal's time is over. A goal with less time to give (ninety minutes planned, an hour available) has its time adjusted, in either direction.
- Also reported: Home's Daily Express said "Next stop: 5:40 PM …" for the goal whose session was already running.

## 2. What changed

**The rule**

- `doneRefused({ day, end }, now, zone)` (week/domain) has no `worked`: today, a goal with a time is refused before its end ("Done opens at 9:00 AM. Finishing early? Adjust its time."). A later day is refused, a day gone by takes Done, as in WI-180.
- `executeIn` checks it on every `complete`, with a running session too. `finishGoalIn` checks it for an own goal with a time today (minutes given with Done still stand as the work).
- The occurrence's `worked` flag (WI-180) is gone from the week's view and the board.

**Adjust time**

- `adjustLength(user, { id, minutes })` (execution/service), under the owner lock:
  - the goal must be open (PLANNED or IN_PROGRESS) and the owner's;
  - its end becomes its start plus the new length (1 to 600 minutes), shorter or longer;
  - never under the minutes already recorded on it, a running session counted to now;
  - its reminders are cleared, and its latest session gets a note, "Time: 1h 30m → 1h".
- `adjustTimeAction` (schedule/actions) answers "DSA practice is 1h now."
- `DoneAt` (execution/adjust-time.tsx): "Done opens at 10:30 PM, when its time is over." and a link, Adjust time, that opens a length field in place.

**Screens**

- **Home's launcher:** a running goal has Focus and Pause; Done is there once its time is over (`ExecutionControls`' `doneLocked`). Till then `DoneAt` on its own row. The goal that is on now and not started has the same line.
- **Focus:** the running card and the paused card hide Done until the goal's end and show `DoneAt`.
- **The sidebar's paused card:** no Done (it shows only while the goal's time is not over).
- **Goal's rows:** as in WI-180, "Done at 9:00 AM" until the end; a started goal no longer shows Done early.
- **The Daily Express:** "On now: 5:40 PM · Two Pointers" while a session runs on a stop (`TrailStop.on`, the block is IN_PROGRESS), else "Next stop: …".

## 2a. The review's fixes (the rule as it stands)

- **Done follows the work, not only the slot.** The first version held Done until the planned end, so a goal for 10 PM started at 7 PM could not be finished at 8, and Adjust time could not help. `doneRefused` now takes the occurrence's `start` and `workedMs`: a started goal's Done opens once its whole length is recorded in sessions (a running one counted to now); see 2c.6 for the rule as it stands. `workedMs` (week/domain) sums a goal's sessions; the week's view carries it per occurrence.
- **Adjust time down to the time recorded opens Done**, since the length is then worked. This is the honest "I am stopping here".
- **Close the day** passes `gate = false` to `executeIn`: a day being closed takes Done as the owner says it.
- **Minutes given with Done** count as work in `finishGoalIn` instead of skipping the check.
- **An interview's goal** has no Adjust time (`adjustLength` refuses it; the launcher hides the line).
- **Focus** offers Done by the same rule as the server (length worked, this session counted, or the end passed).

## 2b. The two walk-throughs (the owner's ask of 2026-12-16)

Two independent agents used the build as users: one on a full workspace (the daily loop), one on an empty one (a first week, on a phone). Their reports are in `output/walk-a/` and `output/walk-b/`. Fixed here:

- **Remove on a goal in session** is refused ("Pause the running session before removing the goal."). It had left the session running on a row with Done open, and Undo made the goal twice.
- **Skip, then Done:** a time let go today still holds its goal's Done (`finishGoalIn` reads today's skipped times too).
- **Goal's planned rows** (`GoalRowControls`) follow the Done rule and say "Done at 10:40 PM" instead of a button the server refuses.
- **A deleted routine's week goal** with no day left is deleted with it (it stayed in the count and in Close the week).
- **Move on a later day's timed goal** moves it: the row sends its own day as `from` (`moveGoalIn` looked only for today's times and answered "Moved" with nothing moved).
- **Phone rows on Goal** wrap: the title takes the line, the buttons go under it.
- **The Daily Express** names a stop still ahead as next; one whose time has passed reads "Still open: …" (`TrailStop.late`).
- **Words:** "Next: … at 7:30 AM" and the job follow-up time in 12-hour; "Type a time such as 9:30 AM." and "Choose at least one day." instead of raw validation text; the routine overlap message names the control under More; the landing says "Set a long-term goal" and no "Seven at most"; the goals panel says goal, not target; a full Big 3 says so in the ⋯ menu; a paused goal on Goal says Resume; Adjust time answers in place on Focus.

## 2c. The six the owner asked to fix too

1. **Home's count is goals only.** Work logged with Did something else is marked (`EXTRA_WORK` as the block's note, `isExtraWork`) and left out of Home's "X of Y done" and of the Daily Express's stops. It stays on the day with its time.
2. **An overlap is said.** After Adjust time, Goal's add box and Set a time, the answer names what the time now lies over (`overlapNote`): "It overlaps DSA practice (7:30 AM)." The time is kept; the owner chose it.
3. **A long-term or short-term goal's date** is refused when it is before today ("Choose a date from today on."); a goal whose day has since passed keeps it when other fields are edited. Titles were already held to 160 characters; a long one wraps on the first screen.
4. **Practice says Pattern** everywhere: the first screen, the form, the ⋯ menu and its panel.
5. **Removed, not Deleted,** for a goal taken off its day on Home ("Removed DSA practice.", "Remove this goal"), as on Goal.
6. **A started goal's Done follows only its timer.** `doneRefused`: started (any time recorded), Done opens when its whole length is worked; never started, when its planned end has passed. Home's row for a started goal whose time passed offers Adjust time instead of a Done the server refuses; Focus, the launcher and Goal read the same rule. Stopping short is said by adjusting the time down to what was worked.

## 2d. The final review (one independent reader of the whole diff)

No blocker; four faults in the Done rule's edges and some small ones, all fixed:

- **Adjust time to what was worked opens Done.** The floor was the recorded time rounded up, so a goal paused at 20 min 30 s could be set to 21 at the least and stayed held. It is rounded down now: 20 is allowed and is worked through.
- **The timer and Done end together.** A first session begun inside its slot counted down to the planned end while Done waited for the whole length (9:00–10:30 begun at 9:20: timer at 10:30, Done at 10:50). `focusTarget` is now the goal's whole length from the session's start, whenever it starts; `focusWindow` starts at the session. A shorter session ("Start 15 min") says that Done waits for the goal's whole time.
- **Save time and mark done** takes Done with the logged time (`executeIn` ungated there); it used to refuse and take the logged time back.
- **An interview's goal is never held** (`executeIn` skips the gate for a block with a round; the launcher, Home's row, Goal and Focus the same): it ends when it ends, and it has no Adjust time.
- Small ones: a started goal's row on Goal says "Done when its timer ends"; a goal whose time today was let go has no Done ("Its time today was let go. Start it again to do it, or move it."); the done banner leaves out logged extra work; `overlapNote` names only goals still to do; Remove waits for Pause on a problem's or a roadmap item's goal in session too; Adjust time's button is named "Adjust time: <goal>" (axe).

Left as they are, and why: work logged with Did something else before WI-182 has no mark, so those older rows still count on their day (no migration, no rewrite of old rows); a goal the owner made by hand whose note is exactly "Did something else" reads as extra work.

## 3. Tests

- `tests/one-goal-database.test.ts`: Done refused with a session running; `adjustLength` refuses a length under the time recorded, shortens and lengthens, notes the session, opens Done at the new end, and does not find another owner's goal.
- `tests/trail-domain.test.ts`: "On now" for a running stop.
- **Fixtures:** tests that completed a goal mid-session to check something else (notes, minutes, sessions) now set the goal's end first: `execution-database`, `quicklog-database`, `week-goals-database`.
- **Journeys:**
  - the student's journey checks that a session just started offers no Done, says when it opens and offers Adjust time;
  - `scripts/e2e-time-over.ts` (`timeOver`) ends the running goal's time in the journeys' database before each Focus Done;
  - the engineering item's time is 00:50, since at 06:30 a run before that hour failed.

## 4. Left

- Goal's rows have no Adjust time of their own (Home and Focus have it).
- "Save time and mark done" on a goal whose time is not over is refused with the same words; the time is saved by Save alone.
