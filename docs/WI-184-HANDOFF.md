# WI-184 handoff: the streak comes back when asked, Roadmap's parts like Practice's patterns

Live since 2026-12-20: merged as `6575d3d`, Render's deploy `success`. Branch `feat/wi-184-streak-restore`. Migration `20261220000000_roadmap_part_marks` (additive; applied to production by the owner on 2026-12-20, before the merge).

## 1. The owner's report (2026-12-20, after a week of daily use)

- The run ended on Sat 19 Dec. On the 20th the owner chose a reason in Home's card and pressed Enter: nothing happened and nothing was said. The select, the button and the link sat on each other. "Start again from today" then took the option away for good. "The streak restore is not working."
- The sidebar: Roadmap under Practice, Progress under Roadmap.
- Roadmap's parts say only "3 of 4"; Practice's patterns have the count, Start and Mark done. Make them alike, and make the counts easier to read.

## 2. Reproduced, then audited

Reproduced on Asha's test data (a seven-day run, nothing on the 19th): the reason select was live while the one submit button was disabled until today counted, with a grey line beside it; the server refused too. Two independent audits (one as a user through every state, one of the rules and code) agreed on the cause and added:

- the form's classes landed on the `<form>`, whose only child is `ActionForm`'s `<fieldset>`, so the fields were plain blocks with no gap;
- "Start again from today" only set a 30-day cookie that hid the card on Home and Progress, with no way back, though the server would still have taken the bridge all day;
- "only once today counts" protected nothing: a bridge followed by a day that does not count ends the run anyway. It only added a second press after the day's work, before midnight;
- a routine's day marked Done with no session did not count the day (its week goal is complete only once every day is), while a one-off goal done the same way did;
- a point earned today could pay for yesterday's gap; the reminder said "Streak abhi shuru nahi hua" on the day a run could come back; the toast said "Day 1. The chain starts today." beside the offer of N days back.

## 3. What changed: the streak

**The rule (ADR-035, amended).** A bridge is asked for at once on the day after the gap, with a reason. The `StreakRepair` row is written then. It holds, and spends its point, only when the day after the gap counts (`streakState`: `repairs.has(d) && run > 0 && counts(next day)`). Asked and still waiting, the run is held: `asked` is true, `broke` stays, no point is spent, the day's dot is not yet a bridged one. If today never counts, the run ended and the point was never spent; the row stays as asked (append-only, one per day), and nothing reads it as a bridge. Every bridge made under the old rule still holds while the records of the day after it stand, because the old rule only allowed one when that day counted (a later timezone change that moves that day's work could now void one). No migration.

- `pointsAtGap`: the points a bridge for yesterday may spend, read before today's bump, so a point today earns never pays for yesterday. `canBridge` is "a run ended yesterday, not yet asked, a point saved".
- `bridgeStreak` (under the owner lock) no longer refuses because today is open. A second press, or another tab, is answered the same and writes nothing more. It returns `{ was, holds, waiting }`; the action says "Brought back with 1 point · Day 8." or "Held with 1 point. Your 7 days come back once today counts: 0 of 25 min so far, or one goal done or logged."
- **A routine's day done counts the day** when it is done on its own day (`readStreak` reads completed blocks that carry a `routineKey` whose `completedAt` falls on their plan's date; an earlier day's row ticked later counts neither day), from 2026-12-20 on (`ROUTINE_DAYS_FROM`). Past days are not recounted.

**The card (`break-card.tsx`, `bridge-form.tsx`), three states.**

1. The run ended, a point saved: the question on its own line, the reason and "Bring it back · 1 point" side by side (always pressable; a wrapper inside the form lays them out), "(2 of 2 saved)" and "It holds once today counts." when it does not yet. Under it "Let it go and start again".
2. Asked: one line, "Your 7 days in a row are held with 1 point. They come back once today counts: 0 of 25 min so far, or one goal done or logged." Nothing to press; shown whatever the cookie says.
3. Today counted: "Brought back with 1 point · Day 8" for the rest of the day (unchanged).

"Let it go" still hides the card on Home for that gap, but Progress (`always`) keeps the card all day while a point is saved, so there is a way back. `/roadmap/[id]` opens on the same part as the banner (`studyPart`). The header's chip shows the held run's days, unlit, until today counts; the toast waits while a run can still come back; Progress's headline says "Your 7 days in a row are held"; the reminder's streak line and Rumi's facts say the same.

## 4. What changed: Roadmap, Practice and the menu

- **The menu** (`areas/domain.ts` `MENU`, `components/navigation.tsx`): Home, Goal, Practice, Roadmap, Progress, Jobs, Rumi, Settings. The phone bar is unchanged (Home, Goal, Practice, Progress).
- **A part's row is a pattern's row** (`roadmap/sections.tsx`, `PartControls`): the chevron, "Part 03" and its name (a link to its page), the count, Start and Mark done in Practice's slots.
  - **Start** makes the part the current study (`User.currentRoadmapId`, `currentRoadmapPart`; `startPart`). No timer starts; the banner's Start does that for its next item. Not offered on a part that is current, marked or has nothing left.
  - **Mark done** is the owner's mark on the part (`RoadmapPartCompletion`, `setPartComplete`), as `PatternCompletion` is on a pattern (ADR-038): it reads "Done ✓", has Not done, and changes no item, ladder or week goal. Marking the part in study done clears it from study.
  - `currentStudy(roadmaps, activity, marks)`: the chosen part while it has something left and is not marked; else the roadmap in use at its next item, passing over parts marked done; when every part left is marked, the next item stands. Only the banner's part is "Current".
- **Counts read at a glance** (`components/tally.tsx`, `Tally`): the number done is bold; a count that has begun is ink, one not begun is quiet, a full one is green with a tick. Used by Roadmap's sections, parts and banner and by Practice's phases and patterns.
- Start fresh, both reset scripts and the export know the new table and columns; `LATEST_MIGRATION` is the new migration.

## 5. Tests

- `tests/streak-domain.test.ts`, `tests/streak-database.test.ts`: asked at once, held, holds when today counts, left ended when it never does (point kept), a second press answered, a routine's day done counts. Four older tests stated the old rule ("refused until today counts", "disabled with its reason", "one bridge and one refusal") and now state the new one.
- `tests/roadmap-part-marks.test.ts`: `currentStudy` with marks; Start and Mark done in PostgreSQL (no item changes, another owner's roadmap refused, a part that is not one refused); the migration additive, the mark unique and gone with its roadmap.
- `tests/practice-wi167.test.ts`: Roadmap's banner count is the `Tally`, still on one line.

## 6. For the owner

- The migration `20261220000000_roadmap_part_marks` was applied to production by the owner on 2026-12-20, after a verified backup, before the merge.
- "A routine's day done counts" begins on 2026-12-20 (`ROUTINE_DAYS_FROM`, the owner's word the same day): the days before it are counted as they always were, so no past run or best changes.
- The run that ended on 19 Dec cannot be brought back after the 20th: a bridge is for the day after the gap only (unchanged).
