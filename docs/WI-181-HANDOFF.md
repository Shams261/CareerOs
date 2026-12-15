# WI-181 handoff: speed, a typed Big 3, the Any day band, a floating ⋯

Branch `feat/wi-181-speed-and-big3`, 2026-12-15. No migration. **Live:** merged as `78cbf94`, Render's deploy `success`.

## 1. The owner's asks (2026-12-15, night)

1. "Are we not caching? Going back from Goal to Home takes time, after signing in too." Is the system scalable, available, fast, consistent: are the NFRs met?
2. The Big 3 should take a typed goal, not only a star from ⋯.
3. Goals for "any day" need a clear heading of their own.
4. The ⋯ menu opens big in a corner and stretches the row. It should save space.
5. Tomorrow's routine marked done while testing stays done.

The owner went to sleep and asked for the work to be developed, pushed and merged.

## 2. The system, as it is (the answer to 1)

**What caching there is**

- Every page renders on the server (Render free, 0.1 CPU, Ohio) and reads PostgreSQL in Supabase (Canada Central), so each statement is a cross-region round trip.
- Read-only snapshots are cached for three minutes (`memo`, ADR-017).
- The day's blocks, sessions and goals are never cached, so nothing on screen is stale.
- The browser kept a page for 30 seconds (`staleTimes`).

**Home's reads, measured locally**

- 16 statements, about 6 of them one after another:
  1. the first wave;
  2. the planning count;
  3. the routine-link count (since WI-180);
  4. the week's goals and the day;
  5. the goals' times;
  6. the routines' count.

**The NFRs, plainly**

- **Consistency:** strong (transactions, the owner lock, the server enforces the rules).
- **Availability:** what one free instance gives.
- **Scalability:** a single owner's app on free tiers.
- **Performance:** where the owner felt the gap.

## 3. What changed

- **Pages kept longer:** `staleTimes` went from 30 s to 120 s for dynamic and static pages. Going back and forth within two minutes shows a page at once. Not longer, so a passed "Done at" wait or another device's change shows within two minutes. Every server action still revalidates, so a change is never hidden.
- **Fewer round trips in a row:**
  - `generateThroughSunday` returns whether it planned a day.
  - Home (`todayPage`) and Goal run it beside `ensureRoutineGoals`, and link again only when days were just planned.
  - Home reads `routineGoals` alongside the week's goals instead of after them.
  - A usual view waits two round trips less.
- **Typed Big 3:**
  - An empty Big 3 place has a field, "Type a Big 3 goal…".
  - `addBigThree` (week/service, `addBigThreeAction`) adds an own goal for any day and gives it the first free place, in one transaction under the owner lock.
  - It refuses in words when the three are chosen or the week has ended.
- **Any day band:** Goal's goals for no day are a band like the days, "Any day this week · N goals", with "No day set: do these whenever you have time this week."
- **The ⋯ on Goal:**
  - It floats over the list: `room` is no longer passed by `GoalRow` and `RoutineDayRow`, so the row does not grow.
  - The list's height is capped (`max-h-[min(24rem,70vh)]`, scrolls inside).
- **Not done:** a routine's done row on today or a later day has Not done, for a day marked done by mistake before WI-180.

## 4. Tests

- `tests/big-three-database.test.ts`:
  - a typed Big 3 takes the first free place, listed;
  - a fourth is refused, and the refused goal is not added (one transaction).
- The gate as before. No migration, so no database steps.

## 5. Left

- The week's routines are still read on every Home view (one statement). A per-request memo could fold them into the week's goals.
- Measuring on production needs the owner's session; the local measure is above.
