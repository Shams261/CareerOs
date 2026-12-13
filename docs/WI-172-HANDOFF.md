# WI-172 handoff: the landing page at `/`

Date: 2026-12-13. Branch: `feat/wi-172-landing`. No migration.

## 1. Why

This is the third of the owner's asks after Version 2 (the plan of 2026-12-12; it was WI-171 until the sprint bubbles went first). The site's address showed only the sign-in card. It now says what Silsila is to anyone who opens it signed out, while sign-in stays the owner's alone.

## 2. What changed

- **`/` is public** (`src/proxy.ts`, `PUBLIC`: `^/$` and the share picture `^/og\.png$`). `src/app/page.tsx` sends a signed-in owner straight to `/today` (`currentSession`, so the gate never redirects to login first). Anyone else gets the landing page. The page reads nothing but the session. Every private page and API is still gated; a signed-out `/today` still goes to `/login`.
- **The landing** (`src/features/landing/landing.tsx`, a server component, no client code). It follows the Garden Planner's order with Silsila's own art:
  - **An illustrated band:** the Weekly Express's valley by day (`express-scene.tsx` with `expressStyle('day')`): the train at Saturday and four of six windows lit at the GOALS station. The wordmark and Sign in sit on it.
  - **The title card:** "Plan once. Show up daily." over the band's foot, with one paragraph on what Silsila does.
  - **How it works:** three numbered steps on pale panels with a white card inside (Set a Target; Choose this week's goals; Show up daily, one tap). Each card has a made-up example.
  - **What keeps you going:** the streak by one plain rule, Rumi with its receipt and Undo, Practice and Jobs.
  - **Start fresh and sprints:** a made-up kept sprint as `SprintBubbles`.
  - **Your data stays yours:** export, Start fresh, and the dedicated Google calendar, with a link to the privacy notice.
  - **A footer:** the domain, "Keep the chain going." and Privacy.
  - **A sticky bar** at the foot: "Private beta · not open to new accounts yet" and Sign in.
- **The signed-out layout** (`src/app/layout.tsx`) lets the landing take the whole width (`:has([data-ui~=landing])`). Sign-in and privacy stay centred.
- **A refused account** reads "Silsila is in private beta and not open to new accounts yet." (`not_owner` in `features/auth/oidc.ts`), and the security, deployment and Google docs say the same.
- **Search engines:**
  - `/` has its own metadata: the title, the description, `index`, the canonical `https://usesilsila.me/`, and Open Graph with `/og.png` (1200×630, taken from the landing at that size, the sticky bar hidden).
  - `robots.txt` allows `/`, `/privacy` and `/og.png` and still disallows the rest.
  - The rest of the app stays `noindex`.
- **Unchanged:** the PWA's `start_url` (`/today`), the sign-in flow, and who can sign in (`OWNER_EMAIL`).

## 3. Two independent reviews (security; UI and copy)

**Security** found nothing High or Medium. Fixed:

- **The share picture's address:** it resolved to `http://localhost:<port>/og.png` in production, because nothing set `metadataBase`. The page now sets `https://usesilsila.me`.
- **Caching:** `/` answers by the session, so the proxy now marks it `private, no-store` too (`tests/proxy.test.ts` checks it).
- **Docs:** the security doc's public paths and caching lines name `/` and `/og.png`.

**UI and copy.** Every claim was checked against the app:

- **The words:**
  - The bar and the refused account no longer promise an invite that does not exist: "not open to new accounts yet".
  - The streak is "one plain rule": 25 minutes recorded, or a goal, problem or lesson done. The bridge comes the next day, once that day counts.
  - Start fresh says what starts again (the Target, the goals, job applications, everything recorded) and what stays (routines, settings, and the roadmaps at zero).
  - Jobs is two lists.
  - The hero no longer says "nothing else to manage".
  - The examples carry no dates that would go stale.
- **The page:**
  - On a phone the band keeps the right of the valley (`xMaxYMax slice`), so the train and the GOALS station stay in.
  - The bar is an `aside` named "Private beta".
  - A link reached by the keyboard is never left under the bar (`scroll-padding-bottom`).
  - The Sign in over the band has a dark focus ring in both themes.
  - Each example card is a `figure` captioned "An example" for screen readers, and the done goal says "(done)".
  - The share picture is taken without the band's Sign in and with the card inside the frame.
- **Left as is:** the band's decorative loops. Every one is `motion-safe:`, so reduced motion stops them all.

## 4. Tests

- `tests/proxy.test.ts`: `/` and `/og.png` answer 200 signed out with no `private` cache header; `/today` and `/og.png/x` do not.
- `e2e/journeys.spec.ts`:
  - **Signed out (an empty storage state):** `/` answers 200 with the title, the three steps and the private beta bar. It is accessible (axe) and fits a phone. The bar's Sign in reaches `/login`. `/today` still goes to login.
  - **The owner:** opening `/` lands on `/today`.
- The landing was checked by hand at 1280×800 and 390×844: no console error, axe clean, and no sideways scroll.

## 5. Owner steps

None. No migration. After the deploy, open https://usesilsila.me in a private window to see the landing as a visitor sees it.
