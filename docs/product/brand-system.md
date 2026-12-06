# Silsila brand system

Silsila is the product name for the existing CareerOS application. The promise is **Plan once. Show up daily.** The supporting line is **Keep the chain going.** Use these at brand moments; keep operational screens specific and factual.

## Identity and typography

**Artwork replacement is pending the original SVG package.** The supplied PDFs contain flattened JPEG images, not vector paths. They have not been raster-traced or passed off as SVG artwork. The previous Cormorant wordmark recreation has been removed. `BrandLogo` currently uses a clearly documented, neutral Inter text fallback with the provisional ring mark; it is not the final supplied lockup.

Place authoritative horizontal, stacked, mark-only and monochrome assets in `public/brand` when supplied; see [Pending artwork](#pending-artwork). Horizontal lockup height should be 30–34px desktop and 26–30px mobile, with clear space of half the mark height where possible. Do not stretch, rotate, redraw, add shadows/gradients or substitute a font for the supplied wordmark.

Inter is used for product UI. Cormorant Garamond semibold appears only in the login hook and Weekly Review heading. [Font configuration](../../src/lib/fonts.ts) uses local WOFF2 files (about 70 KB total), swap rendering and bundled SIL licenses. No runtime font-provider request is required.

## Token layer

[design-tokens.css](../../src/app/design-tokens.css) is the runtime source of truth, with a matching [JSON handoff](../../src/assets/design-tokens.json). Keep both in sync. [globals.css](../../src/app/globals.css) names them for Tailwind (WI-137), and every page's classes read them (the hand-written `app.css` was removed on 2026-12-06); compatibility aliases keep existing components on the same token layer.

In Tailwind classes the roles read: `bg-canvas`, `bg-surface`, `bg-surface-2`, `bg-subtle`, `text-ink`, `text-ink-2`, `text-meta`, `text-primary`, `bg-primary-soft`, `border-border`, `border-divider`, and the semantic `success`, `warning`, `danger`, `info` with `-soft` and `-text`. They follow dark mode without a `dark:` class. Radii are `rounded-sm` (8 px), `-md` (12), `-lg` (16), `-xl` (18) and `-pill`; shadows `shadow-sm` (cards) and `shadow-md` (floating); fonts `font-ui` and `font-display`; the one breakpoint is `phone:` (700 px and below). Tailwind's own palette is switched off, so a colour in a class is always one of these.

| Role              | Light     | Dark      |
| ----------------- | --------- | --------- |
| Canvas            | `#F4F1EA` | `#14130F` |
| Surface (cards)   | `#FFFFFF` | `#1F1E19` |
| Secondary surface | `#FBF9F4` | `#1A1915` |
| Muted surface     | `#ECE7DD` | `#24221D` |
| Text              | `#1B1A16` | `#F3EFE6` |
| Accent/action     | `#1E6B5B` | `#4FB59F` |
| Secondary text    | `#4F4B44` | `#BEB7AA` |
| Meta text         | `#716C63` | `#999286` |
| Border            | `#E6E1D7` | `#35322C` |
| Row divider       | `#EFEBE3` | `#2A2822` |

Two surfaces give depth (WI-017): white cards on the ivory canvas, the secondary surface for the sidebar and inputs, one small shadow on cards and one larger shadow on anything that floats. Meta text (`--muted`) is for metadata only, never for essential content; secondary body copy uses `--ink-2`. The P0 mark uses the teal tint like every other selected state; there is no second accent.

Tokens also cover elevated surfaces, borders, interaction states, focus, typography, radii, spacing, shadows, layout widths and motion. Light is always the default, independent of OS/browser appearance. Settings offers Light and Dark, saved per browser in the `silsila-theme` cookie for one year. The server renders the root class and theme-color from that cookie, including login, without a hydration-time theme switch. Missing or invalid cookies resolve to Light; System is not offered. Native controls use the selected color-scheme. The manifest and favicon default to Light. Teal is reserved for actions, selection and meaningful emphasis; calendar blocks remain neutral.

Semantic base colors match the specification. On light tinted backgrounds, success, warning and info need darker text variants (`#2E7053`, `#8A5A12`, `#496979`) to meet 4.5:1; the base tokens remain unchanged. Dark primary actions use ink text. Status labels accompany colors. Focus remains visible, controls retain their minimum heights, and motion respects reduced-motion preferences.

## Copy and component rules

The philosophy is **Plan → Execute → Record → Review → Continue**. Navigation labels say what you do there: Today, Plan, Roadmap, Practice, Jobs, Weekly review, Settings and Ask Rumi; routes keep their original names (`/calendar`, `/dsa`, `/review`, `/rumi`). Learn (`/learn`) left the navigation in WI-012 and is reachable by URL only. Use factual copy rather than productivity scores, streak pressure or hype. Since WI-059 (the owner's decision of 2026-10-28: a job is needed soon, so the gap should be felt) the facts are **direct**: Today states "Yesterday: 0 of 3 blocks recorded" and the week's recorded time against planned, and Rumi names a kind not recorded yesterday every morning. Direct means counts of the owner's own records, never shame words ("missed", "failed", "didn't"), a streak counter, a score or a pace forecast. Copy uses the owner's words: a block is "Routine", "Changed for this day" or "Added for this day"; never "dated plan", "occurrence", "override" or "generate". Pages carry no taglines; the date, the week or the page's name is the heading. No explanatory paragraph sits under a form.

Login uses the primary hook, descriptor, **Continue with Google** and the mantra. The authenticated shell has no tagline, workspace label or repeated mantra. Today is an agenda: one launcher with one primary action, the day as an open list, one Needs attention list, and panels for the review, the chain and notes (WI-020); Weekly Review allows a restrained editorial heading and is a three-step flow (This week, Reflect, Next week) with a Details view. No landing page or new product feature is added.

## Design principles

From the whole-app design review of 2026-10-21 (archived, see [HISTORY](../HISTORY.md)); every new screen keeps them:

1. **One primary per page, and it is the next thing to do.** Start on Today, Done on a roadmap item, Save attempt on a problem, Log the result on an application. Everything else is secondary or a link.
2. **Feedback never disappears with the row.** Every write that removes or hides something shows its message and its Undo somewhere that stays: the list header, the card, the status line or a toast.
3. **The phone is the "mark it and move on" device.** First screen: the title and the one action. Shell chrome stays under 15% of the viewport. Titles wrap; metadata takes the second line; targets are 44 px.
4. **Labels say what you do, dates look like dates.** No raw keys, no ISO strings, no timezone ids, no glyphs doing the work of icons. One helper per format (`shortDate`, `weekdayDate`, `hhmm`).
5. **Same thing, same recipe.** One button, one row, one filter bar, one form stack, one feedback pattern, two breakpoints. New screens compose these; they do not add another row style.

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

This is a presentation change, with no schema migration or workflow replacement. Keep legacy technical identifiers (`careeros` package/database names, session/OAuth cookies, export schema and filenames, and Google event ownership keys/IDs) stable. Existing Google calendars are reused by ID and retain their recorded name; only newly created dedicated calendars are named Silsila. Existing notification history is not rewritten. Historical WI documentation describes the name used at the time.

## Acceptance and validation

As the owner, I want a consistent, calm identity across planning, execution and review so that the product feels coherent while my existing data and workflows continue to work.

Local verification on 2026-09-26: lint, TypeScript, production build and all 199 tests across 25 files passed using disposable PostgreSQL. Desktop and 390px viewport screenshots were inspected for Login, Today, Calendar, DSA, Learn, Jobs, Review and Settings in the browser's dark theme. Authenticated pages had equal document content/client widths (375px plus the viewport scrollbar); navigation scrolls within its own container. Fake-provider sign-out/sign-in passed; no browser errors were reported. Real Google Calendar/push delivery was not part of this visual pass.

Calculated contrast: light primary text/canvas 15.71:1, secondary text/surface 5.54:1, action text/teal 6.24:1; dark equivalents 16.20:1, 8.65:1 and 7.47:1. Semantic text variants address the sub-4.5:1 supplied light combinations. These are token checks, not a claim of a complete WCAG audit. A full light-theme browser and assistive-technology audit remains a release check.

Remaining visual debt: original SVG lockups/mark/monochrome asset integration and icon exports from that artwork. No authentic SVGs are fabricated from the PDFs.

## Light-default theme follow-up

Theme behavior is now independent of OS appearance. The server resolves the saved cookie before rendering HTML and viewport metadata, so no client-side theme detection or hydration correction is required. Login uses the same saved preference and defaults to Light when none exists. The brand palette is unchanged.

Verification: all 205 tests in 26 files, lint, typecheck and build passed. Chrome confirmed Light on initial Settings, explicit Dark after saving and reloading, Light after switching back and reloading, matching color-scheme/theme-color values, and Light login after sign-out. Full OS Light/Dark matrix, Firefox and Safari/WebKit acceptance remain unverified; Safari control was interrupted. No cross-browser pass is claimed.

## Moments and sound (Version 2, ADR-021)

- A moment marks a real event (a focus session reaching its time, a day closed) once, quietly. No confetti, counters, streaks, badges to collect, scores or comparisons.
- Sound is off by default and always the owner's choice. The only sound in WI-027 is the end-of-focus chime: two soft synthesised notes, played once, switched on in Focus ("Chime at the end").
- Motion stays inside `prefers-reduced-motion: no-preference`; repeated actions stay instant.
