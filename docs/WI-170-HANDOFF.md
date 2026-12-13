# WI-170 — The trail poster look and Home's day trail

**Date:** 2026-12-12 · **Branch:** `feat/wi-170-poster-look` · **Migration:** none · **ADR:** ADR-045

## 1. What the owner asked

The owner found the app "white and greenish" and asked for the look of a "New hire guide" HTML they downloaded (an illustrated trail poster). They want it on Home, so that finishing one of the day's goals feels like a step forward, and then in the colours, styling and motion of the whole app. The text and its fonts were to stay.

## 2. What changed

This section is the first build. The owner's reviews changed parts of it; sections 4 to 6 say how, and the state at the end is this:

- **The palette** (`design-tokens.css`, `design-tokens.json`):
  - **Light:** cream canvas, white cards, petrol text, a petrol-blue action, teal for the route, progress and done (red stays for what is late), gold for a reached stop and the best mark.
  - **Dark:** a petrol night with a gold action, a teal route and a muted gold outline (`#C9A24A`).
  - **New tokens:** `--accent`, `--accent-soft`, `--gold`, `--gold-soft`, `--outline`, `--poster-shade`, `--shadow-poster`, `--shadow-poster-sm`, `--scene-*` and `--bubble-*`, named for Tailwind as `accent`, `gold` and `outline`. `--accent` and `--accent-soft` are kept for the palette but no screen reads them yet (late uses `--danger`).
- **Poster cards, menus and buttons:**
  - A 2px outline and an offset shadow on each page's main card and on `MoreMenu`'s list; the lists under a main card are light (the `CARD` look and the list cards).
  - Boxed buttons (`button-class.ts`) have the outline too, and lift onto their shadow under the pointer (`LIFT`); a button inside a ⋯ menu does not lift.
  - Inputs, dividers and rows keep the soft border.
- **Home's day trail** (`today/trail-domain.ts`, `today/trail.tsx`), as it ends: "The Daily Express", a cable line in Goal's valley (section 5, item 4):
  - **The stops:** `trailStops` makes the goals Home's list counts into the stops: the timed goals in time order, then the ones without a time, seven at most.
  - **A stop opens a card:** the title, its time, done or not, and "Go to it in my day". That scrolls to the goal's row (`block-…`; `goal-…` added on `untimed.tsx`), makes it glow gold for a moment (`[data-trail-found]`), and focuses the row, never its Done button. Escape and × close the card.
  - **Placement:** above the day's card, wide and on a phone, drawn once; on a phone a short strip, so the goal and its Start stay on the first screen (WI-152).
  - **Done is still said once,** by the day's banner; the trail only moves.
- **Motion** (`globals.css`): `trail-found` and the `express-*` keyframes (section 5). All of it is `motion-safe:`, and it pauses off the screen.
- **Docs:** ADR-045, the brand system's colour table and its poster rules, CLAUDE.md (tokens, the code map), `features.md`, the CHANGELOG, and the README screenshots taken again (the fictional "Asha", disposable database).

## 3. Tests

- **New:**
  - `tests/trail-domain.test.ts` (5): order, cancelled goals, a counted goal not finished, seven at most, legs, the words.
  - `tests/theme-contrast.test.ts` (54): every text colour on the canvas and both surfaces, and each soft tint, at 4.5:1 in both themes, read from the tokens file.
  - An e2e journey: Home's trail, its stops, a stop's card with axe, "Go to it" makes the row glow, and the phone width.
- **Existing journeys** run with axe on every page in the new colours.

## 4. The audit and the owner's four answers (2026-12-12)

**A code and accessibility reviewer** found three High issues. Fixed:

- **(High) The picture and the stops could come apart:** the box's height now follows the drawing's own (`style={{height: h}}`).
- **(High) "Go to it" found hidden rows.** A done row folded under Earlier opens the fold first; the goal that is on now leads to the top of the day's card (`#day-top`).
- **(High) Dark edges were invisible:** a light petrol outline, `--poster-shade` for the shadow, and the selected stop in ink.
- **(Medium) Also fixed:**
  - the walker reaches the summit when every goal is done;
  - one count for the line, the bar and the ticks;
  - the card takes the focus and gives it back to its stop, with `aria-controls`;
  - Escape works only while the focus is in the trail;
  - the picture lets a click through;
  - the card stays inside the box;
  - `design-tokens.json` is synced, with a test;
  - the outline is 3:1 on a card in both themes, with a test.
- **(Low) Also fixed:** the halo sits behind the letter and pulses four times; emoji-safe initials and cuts; the number is said once; reduced motion is respected for the scroll; the scene is memoized; menu rows do not lift.

**A designer reviewer** led to four questions for the owner, who chose:

1. **On a phone,** a 140px strip under the greeting, labels in the card (the goal and its Start stay on the first screen).
2. **The route teal,** and a reached stop gold with a tick (red stays for what is late).
3. **Small motifs:** the sidebar vignette on every page, the week as a summit on Progress, and lighter lists (secondary buttons with a soft edge, Jobs' rows with no offset shadow).
4. **A cream-gold tint** for what is selected or active.

Not done yet, by the owner's word ("pehle locally aur achhe se"): illustrated empty states and a motif per page header. The work stays local until the owner says so.

### The owner's look at Practice and Progress (2026-12-13)

- **The rule:** one poster card per page; lists and the rest have a hairline and the card shadow (`PANEL` light, `POSTER_PANEL` for the one).
- **Practice:**
  - The pattern list is light.
  - Start is the row's one boxed action; Mark done is a link.
  - A pattern with every problem solved has no Start.
- **Fields:** every input, select and textarea is white with a clear edge (`globals.css`); cream is for what is selected or active.
- **Progress** (2,765px to 1,137px at 1280x800):
  - **Close the week** is a short card ("2 goals to carry or drop · 4 done") with one button. Its three parts open in a panel (`SidePanel` `close-week`), with Add a goal behind a link.
  - **This week:** the summit sits in the card's corner, and the points and the runs are under "Streak details".
  - **Earlier weeks** shows three, with "N earlier weeks". Each row is one line; carried and dropped are said when a week opens (`earlierWeekLine`).
  - **The season** is a plain line.
  - **Job search** is one line of totals, with the table under "Show the funnel".
  - **Two journeys** open the panel and the funnel first.

### Roadmap, Jobs, Goal and Settings (the owner's review)

- **Roadmap:**
  - The parts list is light.
  - "Find an item" is one full line, at the left.
- **Jobs:**
  - A summary poster card at the top, with the moves that are yours and theirs and the next interview.
  - The applications are rows of one light list (`JOB_LIST`), two lines each.
  - A row's move is a link.
  - Icons are red only when late, gold otherwise.
- **The application page:**
  - The next step is the poster card and Details is light.
  - Prep items are not struck through.
- **Goal:** the ⋯ is a bare icon at rest, on every page (`MoreMenu`). A caller with its own icon keeps its box.
- **Settings:** no group is a poster card.

### The second audit (two more independent agents) and its fixes

- **Jobs:** a row's focus ring is drawn inside the row.
- **Close the week:**
  - The answers are kept as a draft: since the review of 2026-12-13 the two questions are inside the closing form (they were joined to it by `form=`, outside it, so the draft never saw them and closing the panel lost them; a journey types, presses Escape and reopens). Save answers keeps the panel open.
  - The panel closes with its card once the week is closed (`CloseWithCard` in `side-panel.tsx`), and hands the focus to the closed week's line (`then="week-closed"`), since the card's button has gone.
  - Add a goal's disclosure carries its draft.
- **Cards:**
  - The shared `CARD` is light.
  - Home's day card is light, so the trail is the one poster.
  - Practice's Start is the soft secondary button.
- **Dark mode:** the poster edge is a muted gold (`--outline` #c9a24a).
- **Field edges:** 3:1 or more in both themes (`--border-strong` light #a08a5c, dark #5f93aa), checked by `theme-contrast.test.ts`.
- **Small fixes:**
  - Jobs on a phone: Done is aligned with the other rows' actions.
  - A hidden search row leaves no stray line.
  - The funnel line has plurals and leaves out zeros.
  - "N earlier weeks".
  - Stale comments are gone.
- **Left as they are:**
  - the panel's own Close beside "Close the week";
  - the application page's ⋯ on its own line on a phone;
  - a "·" that can start a wrapped line.

### The owner's four asks after seeing it (2026-12-13)

1. **The phone's flag:** on the short strip the summit stands lower and the pole is shorter (`route(…, wide)`, `pole`), so the flag is in the picture.
2. **The sprint bubbles were hard to find:** they are on a saved sprint's page only. Progress → Sprints now shows each sprint's first four as small bubbles in its row (`MiniBubbles` in `sprint/sections.tsx`).
3. **Goal's week is the Weekly Express** (`week/express.tsx`, `express-view.tsx`, `express-scene.tsx`, `express-palette.ts`, `express-domain.ts`; `week/path-domain.ts`; `tests/week-express.test.ts`, `tests/week-path.test.ts`):
   - **How it got here:**
     - a zigzag with a flag per goal: the owner found it busy;
     - a plain straight line: the owner found it plain;
     - a road trip: replaced;
     - four animated samples (`output/week-samples.html`), then an enhanced train (`output/train-samples.html`).
     - The owner then brought a video and a page of their own, "Weekly Express" (made in another tool, `output/codex/`), and chose it: "same chahiye, din ke hisaab se rang badle".
   - **What it is:** the week as a train on a stone viaduct in front of a lake and mountains.
     - Each day is a plate on the viaduct: gold with a tick once counted, pale gold when kept with a saved point, cream otherwise, dashed ahead, with TODAY under today. The plates are buttons: pressing one runs the train to that station, and the arrow keys move along them.
     - Rumi rides at the engine's window. The wheels turn by the distance run and the coupling rod swings. The engine smokes, and its headlight shines at night.
     - At the line's end is the GOALS station, with one window per listed goal; a window lights gold once its goal is done.
     - Below the picture: the chosen day ("Saturday · Day 6 of 7 · today"), Days counted with seven segments (one per day, by position), Goals done (one segment per goal), and View goals, which jumps to the list.
   - **The sky follows the owner's clock**, checked every minute (`timeOfDay`, `hourIn`):
     - night from 20:00 to 06:00;
     - the low sun from 06:00 to 08:00 and from 17:00 to 20:00;
     - day in between.
     - The picture's colours are custom properties on the card (`expressStyle`), so a change of hour fades the fills. They follow the clock, not the app's theme; the card around the picture, its words and its buttons follow the theme.
   - **Taken from the owner's page:** the picture, its three palettes and its motion. Ported as React and SVG, with the colours as properties.
   - **Left out of the owner's page:**
     - the Cable car mode and the time-of-day buttons (the hour decides);
     - the sound;
     - the brand header;
     - the in-picture goal list (Goal's own list is under the picture);
     - the confetti.
   - **How it is built:**
     - The picture is drawn on the server (`express-scene.tsx`, fixed seeds, so it is the same on every visit) and passed into the client view.
     - The client view (`express-view.tsx`) moves the train frame by frame outside React (`runner`), positions the goals station for a phone, and owns the plates, Replay and Pause.
     - Rumi's picture is `/mascot/head-open-sm.webp`, the same file the owner's page embedded.
     - The train waits hidden (`data-waiting`) until its first run, so it is never seen to jump.
     - With reduced motion nothing moves, and the train stands at its station.
   - **On a phone** the picture shows the line's last 720 of its 1200 width (the stations spread across it), and the goals station stands smaller on the hill. The title sits above the picture, and Replay becomes an icon.
   - **The owner's two asks on it (2026-12-13):**
     - On a phone the card is short. The picture shows less sky (`PHONE_VIEW`, with the plates at `stopTop`), the title is one smaller line, and the two meters are one line ("1/7 days · 3/6 goals"), so the list starts on the first screen.
     - The motion stops while the card is off the screen (`useOffscreenPause` sets `data-offscreen`, and `STILL_WHEN_HIDDEN` pauses every animation inside it).
   - **A plate's name starts with what it shows** ("Sun 13 Dec, today"). An `aria-label` that did not start with the plate's visible "Sun TODAY" failed axe's label-content-name-mismatch in all three browsers.
   - **Kept from the road trip:** `path-domain.ts` (the days' states from the streak, the words for a screen reader, where the train stands in a past week) and when Goal shows the card (the streak read and the week within its 400 days).
   - **Removed:** `week/path.tsx`, and its keyframes `week-sun`, `week-reveal`, `week-bob`, `week-stop` and a second `week-rise`. That `week-rise` had silently overridden the older one of the same name.
4. **Home in Goal's style** (the owner's word of 2026-12-13: "home goal jaisa style, zyada achcha aur consistent"):
   - The trail is a cable line in the Weekly Express's valley. It is the Cable car mode of the owner's own page ("The Alpine Line").
   - Today's goals are stops along the cable (`cableStopX`). Their plates stand on the meadow in Goal's look, gold with a tick once done; wide, a plate shows its number and time, and on a phone its number.
   - The cable car, with Rumi at its window, waits by the first tower. It rides to the last stop reached as goals are done (in the line's order, as the walker did) and to the TODAY station once all are (`cableCarX`). The station lights one window per goal done.
   - The sky follows the owner's clock, as on Goal.
   - **Its name is "The Daily Express"** (the owner's ask of 2026-12-13: Daily Express or Daily Goal Express; the shorter one pairs with the Weekly Express). The band over the picture has the name and the next stop by its goal (`nextStopLine`: "Next stop: 16:00 · Two Pointers", "Every stop reached today", "2 more on the list"). The owner found "1 of 3 goals" and "2 of 16" unclear, so the count and the bar left the band; the count stays for a screen reader (`trailLine`, `sr-only`).
   - A plate shows the goal's time only ("1 · 14:00" read as two times), "Any time" for one without, and a tick once done. On a phone a plate takes more of its share (`--pw`), and past four stops it shows only the tick.
   - A stop's card and "Go to it in my day" are unchanged. The e2e journey checks the name and the next stop instead of the bar.
   - On a phone it is still a short strip (about 120px) under the greeting.
   - Removed: the walker and its initial, the drawn route and the summit, and the keyframes `trail-halo`, `trail-flag` and `trail-cloud`. The `--scene-*` tokens stay for the sidebar's vignette and Progress's summit (`components/landscape.tsx`).
   - The stop card renders once, for the width (`usePhone`), so its id is never doubled.
5. **Home is lighter:**
   - The right column (This week, Target, Notes) is one line under the greeting (`HomeFacts`).
   - This week is a link to Goal.
   - The day takes the whole width (`TODAY_WORKSPACE_RAIL` and `TODAY_RAIL` deleted).
   - The finished day says "All 3 of today’s goals done." with a gold tick.
   - The owner's word was "Target of the day"; it stays "Target", since it names the whole Target.
   - On a phone the line is two short rows: the tap height comes from padding, the Target is cut with "…", and the Notes label is for screen readers only.
   - Its three facts are named groups, not regions. The e2e selectors moved with them.
   - `week-side.tsx` became `home-facts.tsx`; `weekNow` left the page's view.
6. **Sprint bubbles:** a value too long for the small circle is set smaller, and hours are rounded.

## 5. Gate

- **Static checks:** lint (0 errors), Prettier, typecheck, knip, and the docs check are clean.
- **`test:ci`:** 228 files, 1,497 tests.
- **Build:** OK.
- **e2e:** 38 of 38 in Chromium, Firefox and WebKit, after the last fix.
- **Two journeys were changed to the new design:**
  - Close the week opens its panel first, and Add a goal opens its link.
  - The funnel table opens from "Show the funnel".
- **One journey was made to wait:** the trail's stops are drawn after it measures its width (a WebKit flake).
- **README screenshots** were taken again (the fictional "Asha").

## 6. Owner's steps

None needed. After the deploy, open Home with a few goals today and press a stop.
