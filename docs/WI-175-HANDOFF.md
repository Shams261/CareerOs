# WI-175 handoff: the landing page grows; six hours without use sign you out

Branch `feat/wi-175-landing-grows`, 2026-12-13. No migration. **Live:** merged as `a51c567` on 2026-12-13, Render's deploy `success`.

## 1. The owner's asks and choices (2026-12-13)

- **The hero.** The landing's header should say what the name means, consistency, without a word of explanation: "a seed, water, it grows, leaves, fruit". I made six animated prototypes (`output/ideas175/`, videos in `output/ideas175/video/`). The owner chose idea 5, ideas 1 and 3 together: a seed, a vine, each dotted letter rising from it as a can waters it, buds that become fruit.
- **Two small touches.** The hero's sky follows the visitor's own clock. Once it rests, a letter pressed is watered again and sways.
- **The train moves down.** The Weekly Express leaves the hero for a "See your week" section under it.
- **The footer.** Two trains on one page would repeat, so the owner chose footer option A: the same night valley without the train, and the tree the seed became, full and in fruit, with fireflies.
- **The streak tile.** It shows idea 6: the dotted name fills drop by drop while a count runs from Day 1 to Day 365.
- **Sign-in.** Six hours without use sign you out. Every visit resets the six hours.
- **The landing for the owner.** Signed in, `usesilsila.me` shows the landing too, with "Open Silsila" in place of Sign in.

## 2. What changed

**The hero, `src/features/landing/grow-hero.tsx` (client).**

- The finished picture is drawn by the server from measured numbers (`grow-geometry.ts`):
  - the app's own font file (Cormorant Garamond 600), "Silsila" at 220 on a 1200 by 400 picture, baseline 292, leaned −10° about its baseline as the WI-173 lettering was;
  - each letter's start (getStartPositionOfChar);
  - each i's dot (its ink, scanned);
  - seven leaves and each letter's place along the vine (getPointAtLength).

  The measuring script is `output/ideas175/geometry.mjs` (kept out of the repository). Run it again if the font or the size changes.

- While it waits to play, `data-grow="wait"` hides what will grow (`globals.css`, only under `prefers-reduced-motion: no-preference`). The script animates each part with the Web Animations API, then sets `data-grow="done"` on the element itself (React never redraws for it) and cancels every animation, so the picture rests exactly as the server drew it.
- Without script, a `<noscript>` style shows the finished picture. With reduced motion, the picture is finished at once and nothing plays.
- **The sky:** `expressStyle(timeOfDay(visitor's hour))` through `useSyncExternalStore` (the server draws the day). Sunset and night have their own colours; at night the letters' ink is the night palette's title colour.
- **Pressing a letter:** a transparent hit area per letter (`data-g="hit"`, pointer only, inside the `aria-hidden` picture). It is active only once the picture is `done`. The can comes, pours, and the letter sways.

**See your week.** The Weekly Express sits under the hero with a section heading ("See your week", "Your week as a train"); it is the same live example.

**The footer.** `ExpressBack viaduct={false}` (the meadow and the river) and `NightTree` (`night-tree.tsx`): the tree on the right with fruit and seven fireflies (`landing-firefly`, motion-safe only). The train and the GOALS station are gone from it.

**The streak tile.** `DotDays` (`dot-days.tsx`, a canvas in the display face):

- It plays once, when the tile comes into view.
- The first days fill slowest.
- Below the canvas: "Day N", then "Every dot is a day you showed up." on its own line.

**The landing for the owner.**

- `src/app/page.tsx` no longer redirects; it passes `signedIn` to `Landing` (Open Silsila → `/today`).
- The proxy marks `/` with `x-silsila-landing` (`src/server/landing.ts`). It deletes any value a visitor sent on every request, so the root layout draws the landing without the app's shell for the owner too.
- The installed app still opens on Home (`start_url` /today).

**Sessions, `src/server/session.ts`.**

- `SESSION_IDLE_HOURS = 6`. `sessionIdle(lastSeenAt, now)` refuses a session unused for more than six hours, whatever its 30-day expiry (still the longest a session lasts).
- `lastSeenAt` is written at most every ten minutes (was hourly).
- Settings' live sessions leave the idle ones out.
- No migration: existing rows obey the rule at once.

**The share picture.** `public/og.png` shows the grown hero and the promise (`output/proof175/og.mjs`, reduced motion, noon).

## 3. Tests

- `tests/sessions.test.ts`:
  - `sessionIdle` at six hours exactly and a second past;
  - on the database, a visit after 5 h 50 min keeps the session, five more hours still keep it, and six hours and a minute away sign it out and drop it from the live list.
- `tests/proxy.test.ts`: `/` carries the landing mark, and a visitor's forged mark on `/login` is dropped.
- `e2e/journeys.spec.ts`:
  - signed out, the landing has "Your week as a train" and its live week;
  - signed in, `/` stays on the landing with no Sign in, and Open Silsila opens Home (was "goes straight to Home").

## 3b. The independent review and its fixes

An independent reviewer read the diff (no edits). Its one real defect:

- **Open Silsila was a client navigation.** One root layout means Next keeps it, so Home opened without its shell until the first refresh. The landing's internal links are now plain `<a>`, a full load, so the app's own layout is drawn. The journey now checks Home's Workspace sidebar.

Also fixed:

- The hero is never left hidden: the sequence runs in `try/finally`, which rests the picture whatever happens.
- With scripts off, the buds show as fruit.
- With reduced motion, there is no pointer cursor on the letters.
- A firefly sat outside the picture.
- The streak tile loads its exact face; a screen reader gets one sentence, not the running count.
- Settings' live list and the idle rule agree at exactly six hours (`gte`).
- A new test proves a session in steady use still ends at 30 days.
- The comment now says the truth: `lastSeenAt` is written at most every ten minutes, so the sign-out can come up to ten minutes early, never late.

**A choice it raised (kept, for the owner to see):** every request counts as use, including the page's own five-minute refresh and its presence beat. A tab left open and visible on an awake screen therefore stays signed in. A hidden tab, or a locked or sleeping screen, sends nothing, and the six hours run. Counting only presses and typing would need a client-side activity signal.

## 4. Checks by hand

- 1280 and 390, signed out and signed in: no console error, no overflow.
- The hero's frames as it grows (`output/proof175/sheet-hero.png`), and its sunset and night skies with a letter watered (`sheet-sky.png`).
- The streak tile filling (`sheet-tile.png`) and the night footer with the tree (`footer.png`).

## 5. Left for the owner

- On a phone the hero is narrow: the word is about 150 px wide at 390. A phone-only layout (a taller crop with the word larger) is possible if wanted.
- The six-hour rule applies to the installed app on the phone too. A reminder tapped after a night away asks for sign-in again; the owner chose this over keeping 30 days on the phone.
