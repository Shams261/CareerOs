# Silsila brand system

Silsila is the product name for the existing CareerOS application. The promise is **Plan once. Show up daily.** The supporting line is **Keep the chain going.** Use these at brand moments; keep operational screens specific and factual.

## Identity and typography

**Artwork replacement is pending the original SVG package.** The supplied PDFs contain flattened JPEG images, not vector paths. They have not been raster-traced or passed off as SVG artwork. The previous Cormorant wordmark recreation has been removed. `BrandLogo` currently uses a clearly documented, neutral Inter text fallback with the provisional ring mark; it is not the final supplied lockup.

Place authoritative horizontal, stacked, mark-only and monochrome assets in `public/brand` when supplied; see [Pending artwork](#pending-artwork). Horizontal lockup height should be 30–34px desktop and 26–30px mobile, with clear space of half the mark height where possible. Do not stretch, rotate, redraw, add shadows/gradients or substitute a font for the supplied wordmark.

Inter (`font-ui`) is used for product UI. Cormorant Garamond semibold (`font-display`) is the display face: the login hook, every page's title (`PAGE_TITLE` in `src/components/bar-title.ts`: 32 px, 28 on a phone, one look since WI-166) and a few display headings (Practice's phases, Roadmap's sections and Target card, an application's initial on Jobs). [Font configuration](../../src/lib/fonts.ts) uses local WOFF2 files (about 70 KB total), swap rendering and bundled SIL licenses. No runtime font-provider request is required.

**One type scale (WI-168).** Sizes are `@theme` tokens in `globals.css`, each with its line height and a smaller size on a phone: `text-statement` 24 (20 on a phone), `text-card-title` 18 (17), `text-section` 17, `text-row` 15, `text-row-2` 14, `text-body` 15, `text-small` 13, `text-pill` 12 and `text-label` 11.5. The roles that use them (`STATEMENT`, `CARD_TITLE`, `SECTION_HEADING`, `ROW_TITLE`, `ROW_META`, `LABEL`, `EYEBROW`) are in `src/components/ui/classes.ts`. `tests/type-scale.test.ts` refuses a `text-[…rem]` or `text-[…em]` size, with two named exceptions.

## Token layer

[design-tokens.css](../../src/app/design-tokens.css) is the runtime source of truth, with a matching [JSON handoff](../../src/assets/design-tokens.json). Keep both in sync. [globals.css](../../src/app/globals.css) names them for Tailwind (WI-137), and every page's classes read them (the hand-written `app.css` was removed on 2026-12-06); compatibility aliases keep existing components on the same token layer.

In Tailwind classes the roles read: `bg-canvas`, `bg-surface`, `bg-surface-2`, `bg-subtle`, `text-ink`, `text-ink-2`, `text-meta`, `text-primary`, `bg-primary-soft`, `border-border`, `border-divider`, and the semantic `success`, `warning`, `danger`, `info` with `-soft` and `-text`. They follow dark mode without a `dark:` class. Radii are `rounded-sm` (8 px), `-md` (12), `-lg` (16), `-xl` (18) and `-pill`; a token shadow is written `[box-shadow:var(--shadow-sm)]` (cards) or `[box-shadow:var(--shadow-md)]` (floating), because the `shadow-sm` and `shadow-md` utilities are Tailwind's own; fonts `font-ui` and `font-display`; the one breakpoint is `phone:` (700 px and below). Tailwind's own palette is switched off, so a colour in a class is always one of these.

Since WI-170 (ADR-045, the owner's choice of 2026-12-12) the palette is the **trail poster**: cream, petrol, red, gold and teal in flat fields, the owner's "New hire guide" reference. The fonts did not change.

| Role                               | Light     | Dark      |
| ---------------------------------- | --------- | --------- |
| Canvas                             | `#FFF6E3` | `#0A2533` |
| Surface (cards)                    | `#FFFFFF` | `#10384C` |
| Secondary surface                  | `#FDF4DF` | `#0D2E3F` |
| Muted surface                      | `#F6E8C8` | `#143F55` |
| Text (petrol)                      | `#0B3B52` | `#FFF6E3` |
| Action                             | `#0F5C73` | `#F5B731` |
| Route, progress, done (teal)       | `#1F9E97` | `#5CC9BE` |
| Accent (late, warnings)            | `#C42B23` | `#F0862B` |
| Selected / active tint             | `#FDEFC9` | `#463818` |
| Gold (the best mark)               | `#F5B731` | `#F5B731` |
| Secondary text                     | `#3F6577` | `#C9D8DE` |
| Meta text                          | `#496A7C` | `#9DB6C1` |
| Border                             | `#E5D2A8` | `#2A5C73` |
| Outline (poster cards and buttons) | `#0B3B52` | `#C9A24A` |

**The poster look:** main cards, menus and boxed buttons carry a 2px outline (`border-2 border-outline`) and an offset shadow (`[box-shadow:var(--shadow-poster-sm)]` on cards, `--shadow-poster` on what floats). A boxed button lifts onto its shadow under the pointer and settles when pressed. Inputs, dividers and rows keep the soft border. Home's day trail draws its landscape from the `--scene-*` tokens, and a kept sprint's bubbles from the `--bubble-*` tokens. `tests/theme-contrast.test.ts` checks every text colour against the canvas and both surfaces, and each soft tint, at 4.5:1 in both themes.

Tokens also cover elevated surfaces, borders, interaction states, focus, typography, radii, spacing, shadows, layout widths and motion. Light is always the default, independent of OS/browser appearance. Settings offers Light and Dark, saved per browser in the `silsila-theme` cookie for one year. The server renders the root class and theme-color from that cookie, including login, without a hydration-time theme switch. Missing or invalid cookies resolve to Light; System is not offered. Native controls use the selected color-scheme. The manifest and favicon default to Light. Teal is reserved for actions, selection and meaningful emphasis; calendar blocks remain neutral.

Semantic base colors match the specification. On light tinted backgrounds, success, warning and info need darker text variants (`#2E7053`, `#8A5A12`, `#496979`) to meet 4.5:1; the base tokens remain unchanged. Dark primary actions use ink text. Status labels accompany colors. Focus remains visible, controls retain their minimum heights, and motion respects reduced-motion preferences.

## Copy and component rules

The philosophy is **Plan → Execute → Record → Review → Continue**. Navigation labels say what you do there: Home, Goal, Practice, Progress, Roadmap, Jobs, Rumi and Settings (ADR-036); routes keep their original names (`/today`, `/calendar`, `/dsa`, `/progress`, `/roadmap`, `/jobs`, `/rumi`, `/settings`). The phone bar holds Home, Goal, Practice and Progress; the rest sit behind More. When Practice or Jobs is off (Settings → Areas) it leaves the menu. Learn (`/learn`) left the navigation in WI-012 and opens by URL only; the Weekly review (`/review`) reads a closed week and is reached from Progress, where the week is closed (WI-157).

The facts are **direct** (WI-059: the owner wants the gap felt): counts of the owner's own records, said plainly. Since WI-157 the week is one number, "4 of 6 goals · 5 of 7 days counted", and recorded time is one line of every kind. Since WI-150 there is one streak by the owner's own rule (ADR-035), shown as a pill with the week's dots in the header of every page; a run that ended is said once, plainly, with the way to bring it back, and a day that did not count is a neutral dot, never red. There are no scores, pace forecasts, comparisons, shame words or hustle copy; `BANNED_WORDS` (`src/lib/copy.ts`) guards the older lines. Rumi's reminders are fixed templates in Hinglish, firm and short.

Copy uses the owner's words. A planned block is a **goal** on screen and the `Goal` model is the owner's **Target** (code, routes and ids keep their names). A changed goal is "Changed for this day", a manual one "Added for this day". Never "block", "dated plan", "occurrence", "override" or "generate". One word for each act: Start, Done, Remove, Not done, Mark done. Dates are short and day first ("Sat 5 Dec", with the year only when it is not this year); times are 24-hour ("14:30") and typed that way. Pages carry no taglines; the page's name, the date or the week is the heading. No explanatory paragraph sits under a form; rules surface as validation messages.

Login uses the primary hook ("Plan once. Show up daily."), the descriptor, **Continue with Google** and the supporting line. The signed-in shell has no tagline, workspace label or repeated mantra: a sticky header holds the page's title in its band, the streak and the bell. Home greets the owner and shows one card for the whole day, with the goal that is on or next as its first row, and one chosen public-domain quotation by the part of the day (never written by a model; off per browser in Settings → Look). Settings is rows of one recipe (a name, one fact, one control), and every on/off is the one switch, which acts when pressed and says nothing when it worked (ADR-043). No landing page or new product feature is added.

## Design principles

From the whole-app design review of 2026-10-21 (archived, see [HISTORY](../HISTORY.md)); every new screen keeps them:

1. **One primary per page, and it is the next thing to do.** Start on Home, Done on a goal or a roadmap item, How did it go? on a problem or an interview. Everything else is secondary or a link.
2. **Feedback never disappears with the row.** Every write that removes or hides something shows its message and its Undo somewhere that stays: the list header, the card, the status line or a toast.
3. **The phone is the "mark it and move on" device.** First screen: the title and the one action. Shell chrome stays under 15% of the viewport. Titles wrap; metadata takes the second line; targets are 44 px.
4. **Labels say what you do, dates look like dates.** No raw keys, no ISO strings, no timezone ids, no glyphs doing the work of icons. One helper per format (`shortDate`, `weekdayDate`, `hhmm`), and one 24-hour field for every typed time (`TimeField`, WI-166).
5. **Same thing, same recipe.** One button, one row, one switch, one type scale, one card look, one form stack, one feedback pattern. New screens compose these; they do not add another row style.

## Pending artwork

The current reference PDFs contain flattened JPEGs. Original SVG assets are still required; do not trace screenshots, wrap bitmaps in SVG or recreate the supplied wordmark with a font. Expected files for `public/brand/`:

- `silsila-horizontal-light.svg` and `silsila-horizontal-dark.svg`
- `silsila-stacked-light.svg` and `silsila-stacked-dark.svg`
- `silsila-mark-light.svg` and `silsila-mark-dark.svg`
- `silsila-monochrome-light.svg` (for the primary teal background)

Once supplied, wire them into `src/components/brand.tsx`, allow only the required public brand assets through the login gate, and export favicon, PWA and Apple icons from the mark (`pnpm brand:icons` runs `scripts/generate-icons.mjs`). Preserve aspect ratio and half-mark-height clear space. The current Inter name and procedural rings are provisional.

## Assets and maintenance

The existing icon generator now uses the final palette, but its hand-drawn mark remains provisional until the authoritative artwork arrives. Do not treat these icons as approved final logo assets. Then replace the generator's geometry with exports from the supplied mark and regenerate 192px, 512px, maskable 512px, Apple 180px and fallback favicon assets. Preserve the maskable safe area. The manifest and browser theme colors use the final palette.

## Compatibility boundary

This is a presentation change, with no schema migration or workflow replacement. Keep legacy technical identifiers (`careeros` package/database names, session/OAuth cookies, the export's `format: careeros-export`, and Google event ownership keys/IDs) stable. The export's file name changed once, in WI-164, to `silsila-export-<day>.json`. Existing Google calendars are reused by ID and retain their recorded name; only newly created dedicated calendars are named Silsila. Existing notification history is not rewritten. Historical WI documentation describes the name used at the time.

## Acceptance and validation (2026-09-26, a record)

This section and the next record the checks made when the brand landed. The screens they name have been redrawn since; the current gates are in the [release criteria](RELEASE-CRITERIA.md).

As the owner, I want a consistent, calm identity across planning, execution and review so that the product feels coherent while my existing data and workflows continue to work.

Local verification on 2026-09-26: lint, TypeScript, production build and all 199 tests across 25 files passed using disposable PostgreSQL. Desktop and 390px viewport screenshots were inspected for Login, Today, Calendar, DSA, Learn, Jobs, Review and Settings in the browser's dark theme. Authenticated pages had equal document content/client widths (375px plus the viewport scrollbar); navigation scrolls within its own container. Fake-provider sign-out/sign-in passed; no browser errors were reported. Real Google Calendar/push delivery was not part of this visual pass.

Calculated contrast: light primary text/canvas 15.71:1, secondary text/surface 5.54:1, action text/teal 6.24:1; dark equivalents 16.20:1, 8.65:1 and 7.47:1. Semantic text variants address the sub-4.5:1 supplied light combinations. These are token checks, not a claim of a complete WCAG audit. A full light-theme browser and assistive-technology audit remains a release check.

Remaining visual debt: original SVG lockups/mark/monochrome asset integration and icon exports from that artwork. No authentic SVGs are fabricated from the PDFs.

## Light-default theme follow-up (a record)

Theme behavior is now independent of OS appearance. The server resolves the saved cookie before rendering HTML and viewport metadata, so no client-side theme detection or hydration correction is required. Login uses the same saved preference and defaults to Light when none exists. The brand palette is unchanged.

Verification: all 205 tests in 26 files, lint, typecheck and build passed. Chrome confirmed Light on initial Settings, explicit Dark after saving and reloading, Light after switching back and reloading, matching color-scheme/theme-color values, and Light login after sign-out. Full OS Light/Dark matrix, Firefox and Safari/WebKit acceptance remain unverified; Safari control was interrupted. No cross-browser pass is claimed.

## Moments and sound (Version 2, ADR-021)

- A moment marks a real event (a focus session reaching its time, a day closed) once, quietly. No confetti, badges to collect, scores or comparisons. The one counter is the streak, by the owner's own rule since WI-150 (ADR-035).
- Sound is off by default and always the owner's choice. WI-027 added the end-of-focus chime: two soft synthesised notes, played once, switched on in Focus ("Chime at the end"). WI-035 added an ambient sound for Focus (rain or brown noise), also off by default.
- Motion stays inside `prefers-reduced-motion: no-preference`; repeated actions stay instant.
