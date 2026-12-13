# WI-174 handoff: the walk-through's fixes

Branch `feat/wi-174-walkthrough-fixes`, 2026-12-13. No migration. **Live:** merged as `816e303` on 2026-12-13, Render's deploy `success` (the first CI run failed on `knip`, an unused export, fixed in `49d4d5b`).

## 1. Why

After WI-173 went live the owner asked for a full walk-through of the app as a user, and then for the fixes with a step-by-step before/after proof. The walk-through (Asha's fictional workspace, 1280×800 and 390) found three kinds of trouble:

- the day's first action below the first screen of a 13-inch laptop;
- numbers that contradicted each other;
- one task asked in two places, and long backlogs that read as debt.

The before/after pictures come from one database snapshot (`output/wi174/base.dump`, restored before each run). They were taken with `output/wi174/capture.mjs before|after` and are gathered in `output/wi174/WI-174-before-after.pdf`.

## 2. The owner's decisions (2026-12-13)

All three are my recommendations, chosen by the owner:

1. Last week's leftovers are carried or dropped only in Progress's Close the week. Goal shows one line that opens it.
2. The bell folds job to-dos into one row that opens Jobs.
3. A long backlog shows today's three first ("3 revisions for today · 23 more"). The rest open with Show; no record changes.

## 3. What changed

**The first screen.**

- **Home:** the Daily Express's name and next stop sit on its sky, as the Weekly Express's do (a white row before; the phone keeps the row). The meadow under the plates is shorter (`CABLE_VIEW.h` 410, was 440). The focus card is a little tighter on a desktop (`py-6 gap-4`). Start went from 824–868 to 743–787 at 1280×800.
- **Goal:** the Weekly Express shows down to 470 of its 500 on a desktop (`DESKTOP_H`, `preserveAspectRatio="xMaxYMin slice"`, the plates by `--top`/`--top-phone`). The add box moved from 675 to 653. The first goal is still below 800 on Goal: the train card and its stats are the page's hero, and a further cut is the owner's call.

**Numbers that agree.**

- **Progress:** "No time recorded yet this week" (was "Nothing recorded", which read as if the goals had not been recorded; `recordedLine`). Your bests carry no second date ("since 26 Oct" under the sprint's "Since 29 Sep").
- **The bell:**
  - Its label says what it counts: "Notifications: 2 to do" or "1 new, 3 to do" (`bellLabel`).
  - New is shown only when something is new.
  - Two or more job to-dos are one row, "12 job updates", which opens Jobs (`oneJobsRow`); clearing it lasts until a job comes due earlier.
- **Jobs:**
  - The card names the "Next round" (a take-home is a round) with the row's own day words (`roundDay`: Today, Tomorrow, "Mon 14 Dec").
  - An offer with no step reads "Answer the offer", leads the list (`due: 0`) and its button is Set a date.

**Read once.**

- Goal's Done rows say the day they were done ("Done Sat 12 Dec"), so a goal of every day is two days, not one listed twice.
- Last week's leftovers are one line with "Close the week →" (`LastWeekLink`). From Sunday 17:00 that card closes this week, so the old Carry/Drop stays for last week then (`closeWeekWindow(...).evening`).
- Practice's revisions show "3 revisions for today · 23 more" and the panel lists three, the rest behind Show (`TODAY_FIRST` in `src/lib/copy.ts`).
- Jobs' Your move shows three first, plus any application touched in the last hour (`firstMoves`), the rest behind "Show 7 more" (`MoreRows`). The rows stay in the page, hidden, so the live search still finds them.

**Typography (the owner's rule: no line starts with a small letter).**

- A problem's name starts with a capital on screen (`sentenceStart`): 217 of the curriculum's 219 are stored in lower case. The stored title is the owner's and is never rewritten.
- Goal's fact lines start with a capital ("Was for Mon 7 Dec").
- The Current study banners tie their count to the name's last word with a no-break space, so no line starts with "·".

**The phone.**

- Rumi's head folds into its corner when, at rest, it lies on something to press or read (`coversPage`, `COVERED`). It looks under its unfolded size, at five points, after scrolling stops, on load and on a resize.

## 4. Tests

- `tests/bell.test.ts`: the folded jobs row and the label.
- `tests/jobs-domain.test.ts`: the offer's move and `firstMoves`.
- `tests/rumi-button.test.ts`: the new fold reason.
- `tests/progress-close.test.ts`, `tests/progress-bugs-database.test.ts`: the time line's words.
- `e2e/journeys.spec.ts`: the bell's New list appears only with something new.

## 5. Left for the owner

- Goal's first goal at 1280×800 needs the train card shorter still, or its stats strip folded. Ask before changing the hero.
- The bell's Practice row still says "26 problems due for revision". It was left as it is: the decision covered the headings on the pages.
