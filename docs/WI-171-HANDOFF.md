# WI-171 handoff: this sprint so far, as bubbles on Progress

Date: 2026-12-13. Branch: `feat/wi-171-sprint-bubbles`. No migration.

## 1. Why

WI-169 drew a kept sprint's facts as bubbles, each fact in its own soft colour. The owner looked for them and could not find them: they are only on a kept sprint's page, reached after a Start fresh that kept the stretch, so perhaps once a month. On 2026-12-13 the owner asked whether they could be on Progress. My advice, which the owner took:

- Show the sprint **as it goes** on Progress ("This sprint so far", since the last Start fresh), and keep the kept sprint's page as the frozen record.
- Say nothing twice: the season's one line on Progress ("Since … · N days · N sessions") said the same, so it goes, and its Look back link moves under the bubbles.
- The week's one number stays (ADR-039); the bests stay, they cover earlier weeks.
- Do it as its own work item after WI-170 was live.

The landing page, called WI-171 until then, is now WI-172.

## 2. What changed

- **`sprint/bubbles.tsx`** (new): `SprintBubbles`, the bubble grid that `app/sprints/[id]/page.tsx` drew inline (the tones, the `--bubble-*` hue per fact, the float and the turning ring). The kept sprint's page now uses it and looks the same.
- **`sprint/page-data.ts`:**
  - `stretchNow` is the one snapshot of the stretch (`memo`, key `stretch:<day>`), shared by Start fresh's view and Progress. Every write drops it (ADR-017).
  - `sprintSoFar` returns the report, its bubbles with a hidden area's left out, and the day of the length when one is set (`sprintStatus`).
- **`sprint/domain.ts`:** `areaBubbles` leaves out Problems and Lessons while Practice is off, and Applications and Rounds while Jobs is off. An area that is off is hidden everywhere (ADR-037). A kept sprint's page still shows all its facts, because it is a record.
- **`sprint/sections.tsx`:** `SprintSoFarSection` is the card "This sprint so far".
  - It shows "Since 13 Dec · 1 day", with the year when the stretch began in another one ("Since 29 Dec 2026 · 9 days").
  - It shows "· day 3 of 7" only while a length counts this same stretch and has not run out. A length picked later (without a Start fresh) counts from its own day, and one that ran out is Home's end card; then the card says the stretch's days.
  - Below that come the bubbles, or "Nothing recorded yet. A goal done or time recorded shows here."
  - Look back is a link at the foot of the card.
- **`app/progress/page.tsx`:** the card is its own `ProgressSection`, so it fails and streams alone, after this week's card and the streak's break card and before Earlier weeks. The "Your season" section is gone.
- **`sprint/bubbles.tsx`:** a long value ("84 h 45 min", "1 h 45 min") wraps at its space inside the circle instead of running over the ring. This was already true on a kept sprint's page; Progress shows it every day.
- **Removed:**
  - `SeasonSection` (`progress/sections.tsx`), `progressSeason` (`progress/page-data.ts`) and `seasonLine` (`progress/domain.ts`), with its one test case.
  - `seasonFor` (`look-back/service.ts`), which only Progress read. Look back reads `lookBack`. The database test G that held the season's area rule (an area that is off is neither read nor shown) now holds it on `lookBack`.

## 3. Two clean-ups the owner asked for in the same item (2026-12-13)

- **Home's count and its trail by one rule** (`blockDone` in `today/trail-domain.ts`).
  - Home counted done as the completed blocks less one for every goal counted in units still to finish. That included a goal whose block today was let go (SKIPPED) and so was never among the completed. Home could then say "0 of 2" while the trail lit one stop.
  - Now a goal with a time is done when its block is completed and it is not a goal still to finish. `todayPage`'s `goalsToday` and `trailStops` both use `blockDone`, so they cannot differ.
  - This predates WI-170; the trail only made it visible.
- **Dead values gone:**
  - The tokens `--accent`, `--accent-soft`, `--orange` and `--sky`, and the Tailwind colours `accent` and `accent-soft`. No screen read them; late is `--danger`. They were removed from `design-tokens.css`, `design-tokens.json`, `globals.css`, CLAUDE.md, the brand system and ADR-045.
  - `earlierWeekLine`'s `carried` and `dropped`, and the same fields on Progress's earlier-week rows. Since WI-170 each goal's row says it.

## 4. Cost and a trade-off

- A stretch read is the summary Start fresh already makes: about thirteen statements of its own plus the streak's read, in three parallel rounds.
- It is a memo shared with Settings → Data, so it is read at most once every three minutes of reads, and again after any write.
- On Progress it streams in its own section, so the streak and this week's card never wait for it.
- **The trade-off (the review's point 5):** the stretch reads Jobs' tables (applications, rounds) even while Jobs is off, and Practice's attempts. The season line it replaces did not. The bubbles still hide what is off. The read stays whole because Start fresh shares the same snapshot and must keep a complete report. Practice's attempts were already read on Progress by the streak. A separate, area-aware read would need its own memo key; it was not worth a second snapshot.

## 5. Tests

- `tests/progress-page.test.ts`: the page's sections are now This sprint so far, Earlier weeks, Sprints and Job search. A failing sprint read fails its own section only. This replaces the season's case.
- `tests/progress-close.test.ts`: the season line's case is removed with the function.
- `tests/sprint-domain.test.ts`: `areaBubbles` leaves Practice's and Jobs' bubbles out while the area is off, and keeps the rest.
- `tests/progress-bugs-database.test.ts` (G): the area rule is held on Look back.
- `tests/trail-domain.test.ts`: `blockDone`, including a let-go block of a goal still to finish, which takes nothing from the count.
- `e2e/journeys.spec.ts`: Progress's journey reads "This sprint so far" ("Since … · N days" or "day N of M") where it read the season line, and Look back still opens from the page.
- An independent review found the e2e line, the two start dates in one header, "day 7 of 7" after a length ran out, values over the ring, the year, the dead `seasonFor`, and the reads above; all are fixed or written here.

## 6. Owner steps

None. No migration.
