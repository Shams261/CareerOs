# WI-183 handoff: Home and Goal read by time, what is finished goes last, and the streak cheers

Live since 2026-12-16: merged as `f680905`, Render's deploy `success`. Branch `feat/wi-183-home-goal-polish`. No migration.

## 1. The owner's asks (2026-12-16, using the app)

- Home: a goal still to come said "7:45 PM" and "Behavioural interview · Other · 30 min". Say the whole time ("7:45 – 8:15 PM"), drop "Other", keep the length.
- Home: "Earlier" sat between the goal that is on and the ones still to come. What is finished goes last, under a name that says so.
- Goal: say each goal's time and length; make "Done" and "Earlier this week" one section with a clear head; move the routines line off the card's foot to a button near the top.
- See my day: more colour in its type.
- The streak: something that makes the run worth keeping (a flame, a toast).
- A goal's small mark in its own colour, the name left as it is (the owner's choice over a coloured name).

## 2. What changed

**Home (`today/agenda.tsx`, `today/domain.ts`, `schedule/row.ts`, `schedule/block-row.tsx`)**

- A row's time is its start and end (`clockRange` in `src/lib/time.ts`: "7:45 – 8:15 PM", the AM or PM said once when both share it; `TimeRange` breaks it after the dash on a phone). The compact row's time column is 124px (62px on a phone).
- A row's line no longer says the kind of work (`rowMeta`): the company or the owner's note when there is one, then the length. "Other · 30 min" is "30 min".
- The order is the goal that is on or next as the card's first row, Still open (time passed, a decision owed), Now, Later, then the folded line of what is settled, now last and named "Completed · 2 done · 1h 10m recorded" (`earlierFold`; "Let go · 1 skipped" when nothing was done), above Cancelled and Add a goal.
- A row's empty line draws nothing (a lone "·" showed after a done row's name).

**Goal (`week/board.ts`, `quicklog/goal-board.tsx`, `app/calendar/page.tsx`)**

- A goal's row says "7:00 – 7:30 PM · 30 min" (`timeFact`); a planned row's time column says the range too.
- `weekBoard` returns `completed` and `missed` in place of `earlier`: an earlier day's row that was done, and one that was not. A finished goal's done times are left out (its one row stands for them and says the time it was last done in), so nothing is listed twice; a time of it that was not done stays with the rows not done.
- One last section, "Completed this week so far" ("Completed that week" for another week), with a green rule, a tick and what it holds ("2 goals · 3 from earlier days"; the card's head counts goals only): the finished goals, then the earlier days' rows that were done. The earlier rows that were not done fold under it as "Not done earlier this week · 2". Today's finished routine day stays struck under Today and joins the section tomorrow.
- The "Every week … Edit routines" line at the card's foot is gone. "Routines · 2" (or "Add a routine") is a button in the card's head, beside the count; the panel it opens lists them. The `r` shortcut is unchanged.

**See my day (`today/sections/day-panels.tsx`)**: Done and Left are two bordered lists, the heads in the display face; Done in green with a tick, a struck name and its minutes in green; Left with a gold ring and a bold name.

**The streak (`streak/chip.tsx`, `streak/cheer.ts`, `streak/cheer-toast.tsx`, `globals.css`)**

- The header's flame is lit (gold, a small sway where motion is welcome) once today counts.
- On the day today starts to count, one toast under the header, once per day and device (`localStorage` `silsila-streak-cheer`), gone after eight seconds or when closed: `cheerLine(run, best)`, fixed lines filled from the count ("3 days in a row. Keep the chain going.", "A full week in a row. …", "10 days in a row. None of your runs has been longer."). No model's text, no score, no comparison with anyone (ADR-035 stands); it never speaks on a day that does not count.

**A goal's mark (`src/lib/mark.ts`, `components/category-icon.tsx`)**: `markClass(name)` picks one of nine hues (the sprint bubbles' tokens) from the goal's name, so a goal keeps its colour on Home and Goal and from day to day. Home's and Goal's planned rows colour their icon; Goal's goal rows have a dot. Decoration only: nothing is said by colour alone, and the name stays ink.

## 3. Tests

- `tests/schedule-row.test.ts`: `clockRange`, and a row's line without the kind of work (three older expectations changed to the new words).
- `tests/today-compact.test.ts`: the fold's name. `tests/week-board.test.ts`: `completed` and `missed`, a finished goal's done times left out, a routine's earlier days.
- `tests/streak-cheer.test.ts`: the lines.
- Journeys: the Routines button, the Completed section and the Completed fold.

## 4. Checked in the browser

Home, Goal and See my day at 1280×800 and at 375 wide with Asha's data: ranges, the order, the Completed section, the Routines button, the toast; no horizontal overflow.
