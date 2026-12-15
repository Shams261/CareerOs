# WI-179 handoff: the week's Big 3 and their tickets

Branch `feat/wi-179-big-three`, 2026-12-14. Migration `20261215000000_big_three`, applied to production by the owner on 2026-12-15 before the merge. **Live:** merged as `b6f7aca`, Render's deploy `success`.

## 1. The owner's ask and decisions

On 2026-12-14 the owner asked: "What can a week's goal be, so that finishing it gives an acknowledgement, a receipt, a little dopamine? Daily we set goals; for the week, maybe the top 3 goals?"

The plan was approved the same day with three choices:

- **Home:** one quiet line.
- **When one is done:** a ticket card.
- **Order:** the clean-up shipped first.

The app's voice stays: no score, no comparison, facts only, and gold only for what is done.

## 2. What changed

**Data**

- `WeekGoal.bigRank Int?` (table `WeeklyPriority`) holds a goal's place among its week's Big 3, from 1 to 3.
- `week_goal_big_rank` is a CHECK that keeps the value between 1 and 3.
- `week_goal_big_rank_unique` is a partial unique index on `(userId, weekStart, bigRank)`, so one goal holds each place a week.
- The migration is expand-only: the release before it never reads the column.
- The export carries `bigRank`, since it exports whole rows.

**Rules**

- **Setting a star:** `setBigThree(user, goalId, on)` runs under the owner lock.
  - It gives the first free place (`freeBigPlace`).
  - It refuses a fourth: "This week’s Big 3 are chosen. Take one off first."
  - It refuses a week that ended.
  - Starring twice changes nothing. A goal keeps its place when another leaves.
  - Another owner's goal is "not found".
- **Tickets:** `ticketFor(goals, now, zone)` gives the ticket for a Big 3 finished in the last three minutes. When it was the last of three, it is the week's ticket.
  - Tickets are read from `completedAt` and never stored.
  - The ticket book is `ticketBook(user, since)`, which lists the Big 3 of each week.

**Screens**

- **Goal:**
  - Three tickets sit above the list (`BigThreeStrip`, `#big-three`). An empty place says "Star a goal with ⋯".
  - A starred goal's row has a gold star, and its ⋯ has Make it a Big 3 / Take off the Big 3 (offered while fewer than three are chosen).
  - A just-finished Big 3 shows its ticket above the strip, where Done was pressed.
- **Home:** one line under the short-term goal (`BigThreeLine`). It has a "Big 3" link to Goal, then each goal with a star, struck through when done. The ticket shows under the line.
- **The ticket (`BigTicket`):** it stamps itself in once (`ticket-stamp` keyframes, off under reduced motion). It reads "Big 3 · done", the goal, and "Mon 14 Dec · Big 3: 1 of 3 done". Its Close is remembered per device (sessionStorage). The week's ticket says "Week complete · Big 3".
- **Progress:** the Ticket book holds the last eight weeks, a gold ticket for each Big 3 done and "Week complete" when all three were.
- **Rumi:** `get_goals` marks a Big 3 with `bigThree: true`.

## 3. Tests

- **`tests/big-three-database.test.ts`:**
  - three stars and a fourth refused in words;
  - places kept when one leaves;
  - the ticket and the week's ticket from the records, and none on a later visit;
  - the ticket book;
  - another owner's goal refused, and a week that ended refused;
  - the database refuses a second goal in a place and a place 4.
- **`tests/week-goals-domain.test.ts`:** `freeBigPlace`, and `ticketFor`'s window and the week's ticket.
- **Journey:**
  - star a goal on Goal (the strip and the row's star);
  - Done, the ticket and its Close;
  - Home's line and Progress's Ticket book;
  - the page at a phone's width.

## 4. The owner's step before the merge

Apply the migration to production after a backup, in one terminal. Paste Render's `DATABASE_URL` when asked; it is not shown.

```sh
read -s "DATABASE_URL?Render DATABASE_URL: "; echo; export DATABASE_URL
PATH=/opt/homebrew/opt/libpq/bin:$PATH DATABASE_SSL=no-verify pnpm db:backup
DB_PORT=5433 docker compose up -d db
PATH=/opt/homebrew/opt/libpq/bin:$PATH RESTORE_VERIFY_SERVER_URL=postgresql://careeros:careeros@127.0.0.1:5433/careeros pnpm db:restore:verify <the backup file>
DATABASE_SSL=no-verify pnpm db:deploy
unset DATABASE_URL
```

## 5. Left

- Close the week does not yet show the Big 3 by name.
- A removed Big 3 brought back with Undo comes back without its star.
- Rumi cannot star a goal (only the owner can, on Goal).
