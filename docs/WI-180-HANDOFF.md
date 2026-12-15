# WI-180 handoff: one kind of goal, Done at its time, one move a week

Branch `feat/wi-180-one-goal`, 2026-12-15. Migration `20261216000000_one_goal`. The owner applies it to production before the merge.

## 1. The owner's asks (2026-12-15) and decisions

The owner reported four problems:

1. A routine's ⋯ had no Make it a Big 3 and no Move to. A routine and a goal they add should behave the same.
2. Tomorrow's routine showed Done today, and pressing it worked. Done should open at the goal's end time.
3. Move should not be free: "we tend to put things off".
4. A done title was too dark to read. The owner also asked to see last week's Big 3 achievement when the new week opens.

The owner's choices:

- **Done** opens at the end of its time, or earlier after real work. A goal with no time is done any time on its own day.
- **Move:** once a week.
- **A routine** is done when all its days are.
- **The Big 3** stay chosen by hand.

## 2. What changed

**Data** (migration, expand-only):

- `WeekGoal.routineKey TEXT` (the routine's id), with `week_goal_routine_unique` on `(userId, weekStart, routineKey)` where it is set.
- `WeekGoal.movedFrom DATE`.

**A routine is a week goal**

- **Linking:** `ensureRoutineGoals(user, weekStart)` (week/service) does it:
  - It counts the week's routine rows with no `weekGoalId`, and usually stops there.
  - Otherwise, under the lock, it finds or creates the routine's week goal (the title, kind and length of its first row) and links the rows.
  - Home (`todayPage`) and Goal (the page and `planPage` after generation) call it before reading the week.
- **Done:** `fulfilFromBlockIn` finishes a routine's goal only when none of its rows is left open (CANCELLED aside). `reopenFromBlockIn` reopens it when any of its rows is reset.
- **Kept out of other lists:**
  - `unsettled`, `settleWeek` and Carry leave routine goals out;
  - `untimedGoals` leaves them out of Home's goals without a time;
  - `finishGoalIn` refuses a routine goal in words, since it is done a day at a time.
- **Counts:** `routineGoals` still counts only rows not linked, so nothing is counted twice.

**Done opens at its time**

- `doneRefused({ day, end, worked }, now, zone)` (week/domain) holds the rule:
  - a later day is refused ("It is for Wed 16 Dec: Done opens on that day.");
  - a day gone by takes Done;
  - today, a goal with a time is refused before its end unless a session ran ("Done opens at 9:00 AM, or once you start it.").
- **The server** enforces it in `executeIn` (complete, no running session) and `finishGoalIn` (own goals with no count, unless minutes are given).
- **The pages** hide what the server would refuse:
  - `ExecutionControls`' `doneLocked` (Home's launcher and day rows);
  - Goal's `GoalRow` and `RoutineDayRow`, which show "Done at 9:00 AM" today (`DoneLater`).
- **Counted goals:** "+1 done" is held only on a later day.

**One move a week**

- `countMoveIn(tx, userId, goalId, from, to)` (week/service) records the first move to a later day (`movedFrom`) and refuses another from a different day (`MOVED_ONCE`). Pulling a goal earlier never counts.
- It is called from `saveBlockIn` (a goal's time moved) and `pinGoalDayIn` (a day without a time). `moveGoal` passes through both, and its several times count once.
- `moveRoutineDay` (quicklog/goals, `moveRoutineDayAction`) moves one routine day not started yet to a later day of its week, through `saveBlockIn`.
- Goal shows "moved from Mon" and offers only earlier days once a goal has moved.

**Screens**

- **Goal:**
  - **Routine rows:** a routine's goal has a row on each of its days still to come (`weekBoard`'s `routine` branch). `RoutineDayRow` has the day's Start (today), Done or "Done at …", and "N of M days this week". Its ⋯ has Move this day to (chips), Make it a Big 3, Not done (today, once done) and Remove this day.
  - **Last week's Big 3** (`LastWeekBigThree`), from Monday to Wednesday.
- **A done title** everywhere has a thin green strike (`decoration-success decoration-[1.5px]`) in secondary ink.

## 3. Tests

- **`tests/one-goal-database.test.ts`:**
  - a routine becomes one goal, idempotently, can be a Big 3, and is done on its third day and not before;
  - finishing a routine's goal as a whole is refused;
  - Done is refused before its end and on a later day, and taken after Start and work;
  - an own goal for a later day is refused;
  - a goal moves once (the second move is refused), and a routine day moves once.
- **Existing tests:** the 1,538 others pass unchanged.

## 3a. The review's fixes

- **A week that ended is never linked** (`ensureRoutineGoals` returns early for a week before this one), so viewing a past week never rewrites its counts.
- **A routine goal whose days are all done is done** (`finishRoutineIfDoneIn`). This is checked after linking and after one of its days is removed.
- **Home and Goal plan the days, then link the routines, then read the week**, in that order.
- **Close the day's "Tomorrow" is not the week's one move** (`saveBlockIn`'s `countMove: false`).
- **A goal whose only times are on a later day is not done today.** A counted goal for a later day takes no units today.
- **A routine's goal is never moved or started as a whole** (`moveGoalIn` and `startGoalIn` refuse it in words). Taking a goal off its day to "any day" uses its one move.
- **A time with a session recorded opens Done after a pause too** (the occurrence's `worked`).
- **Journeys:**
  - the student's goal moved to tomorrow offers no +1 done today;
  - the week's count may have two digits.

## 4. The owner's step before the merge

Apply the migration to production after a backup, in one terminal. Paste Render's `DATABASE_URL` when asked.

```sh
read -s "DATABASE_URL?Render DATABASE_URL: "; echo; export DATABASE_URL
PATH=/opt/homebrew/opt/libpq/bin:$PATH DATABASE_SSL=no-verify pnpm db:backup
DB_PORT=5433 docker compose up -d db
PATH=/opt/homebrew/opt/libpq/bin:$PATH RESTORE_VERIFY_SERVER_URL=postgresql://careeros:careeros@127.0.0.1:5433/careeros pnpm db:restore:verify <the backup file>
DATABASE_SSL=no-verify pnpm db:deploy
unset DATABASE_URL
```

## 5. Left

- A routine's days on Home are still its rows with the day's ⋯; Home has no Big 3 star for them (Goal has).
- A routine edited mid-week keeps its week goal's title until next week.
- Undoing a move does not clear `movedFrom`, but moving again from the same day is still allowed.
