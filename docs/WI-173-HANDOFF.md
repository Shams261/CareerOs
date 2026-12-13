# WI-173 handoff: the landing page redrawn: dotted letters and the week as a live example

Date: 2026-12-13. Branch: `feat/wi-173-landing-header`. No migration.

## 1. Why

On 2026-12-13, after WI-172 went live, the owner pointed at the Garden Planner's header: a leaned serif name made of small dots, with hand-drawn flowers on both sides, quiet on the canvas above the content. Asked where to use it, the owner chose the landing page's header.

## 1b. The owner's review of the first version (2026-12-13)

The owner looked at it locally and named three problems: the picture under the header looked cut at its foot (the title card sat over the viaduct), there were two Sign in buttons on one page, and the page should be made amazing, with the web as inspiration, checked as a user. A short look at what works on landing pages in 2026:

- **The product working in the hero,** not a picture of it ([SaaSFrame](https://www.saasframe.io/blog/10-saas-landing-page-trends-for-2026-with-real-examples), [DreamHost](https://www.dreamhost.com/blog/product-landing-page-design/)).
- **A bento of features** in tiles of different sizes ([Lapa Ninja](https://www.lapa.ninja/category/bento-grid/page/2)).
- **One clear call to action.**

That review set the redraw in section 2.

## 2. What changed (`src/features/landing/landing.tsx`)

**The redraw after the owner's review:**

- **One Sign in,** and the e2e journey checks that there is one. It sits at the top right as a quiet link, by the owner's choice after my review of 2026-12-13. Only the owner can sign in, and the owner is usually signed in already (30 days, and `/` sends them to Home), so a large sticky button pointed visitors at something they cannot do. The bar at the foot is gone with its `scroll-padding-bottom`. Under the headline a small pill says "Early access · Opening to more people soon". The page's call to action is the live week.
- **The header** is the dotted name between two posies on the canvas. The headline and its paragraph follow, centred, with room under the name.
- **The hero is the Weekly Express itself** (`ExpressView`, the same client view as Goal), with a made-up week: four days counted, Saturday today, four of six goals done. The picture is whole; nothing crops it. A visitor can press a day and the train runs there, and Replay and Pause work. Its sky is fixed to day: `ExpressView` takes `zone: null` to keep `time` and run no clock.
  - This is the landing page's first client code: the view's own bundle. It reads nothing; the week is in the page.
- **"How it works"** and the other sections have an eyebrow and a large centred title in the display face.
- **What keeps you going is a bento:** the streak, Rumi as the wide tile (a Hinglish ask, the answer, the receipt with Undo), Practice with a revision ladder, Jobs with "Your move" and "Waiting on them", and Your data stays yours with the privacy link.
- **Sprints** have their own heading, with the made-up bubbles.
- **The share picture** is the name, the headline and the Weekly Express.
- **The footer, from day to night** (the owner's second review: "the footer is not right"). The page opens on the valley by day and ends on it at night, the week done: the train at the GOALS station with every window lit, the moon, the stars and the headlight.
  - The night sky carries the name, what it means (_सिलसिला: a chain, one day after another_) and "Keep the chain going.", with a soft night shadow so the words read over the peaks. On a phone they sit above the picture.
  - Under it, one line on the night's darkest colour: "Plan once. Show up daily. · usesilsila.me", then "Made with ❤️" and the maker's links (GitHub, LinkedIn, Portfolio, each in a new tab; `MAKER_LINKS`) and Privacy.
  - There is no Sign in in the footer.
  - The night picture's sky is its own gradient (`ExpressBack`'s new `sky` prop), because a gradient takes its colours where it is defined, here in the day hero.
- **Fixed from the header's review:** the posies shrink on a narrow phone, the header hides overflow, and the word's gradient runs from `--route` to `--primary`, so it shows in light too.

**The header as first built:**

- **`Lettering`:** "Silsila" in the display face, leaned by a skew (the font has no italic, and the fonts are not to change). Its letters are made of dots: a dot pattern in a mask over a gradient from `--primary` to `--route-deep`, so the dots follow the theme. A faint copy underneath keeps the word whole. The SVG is `role="img"` named "Silsila", and its box is fitted to the leaned word.
- **`Posy`:** a bunch beside the name on each side, made of the valley's own pines and flowers (`#xp-pine`, `#xp-bloom` from the band's defs), mirrored on the right. The flowers sway as the valley's do, `motion-safe:` only. It is our own art; nothing is taken from the Garden Planner but the idea.
- **The header** is the name between the two posies, centred on the canvas, with Sign in at the top right. The logo pill that sat on the band is gone, because the name is the brand now.
- **The valley under it is shorter**, at `clamp(240px, 30vw, 400px)` and 190px on a phone, and cut from the middle of its height (`xMaxYMid slice`) so the sun stays in. A phone still keeps the right of the valley (the train and the GOALS station).
- **`public/og.png`** is taken again: the name, the valley and the title card.

## 2b. The owner's third review (2026-12-13)

- **Typography:** no line starts with a small letter any more ("· not open to new accounts yet", "usesilsila.me · …"). Where the domain is in a line, it comes after the words.
- **"Private beta"** said little to a visitor. It is **Early access** now: the pill under the headline reads "Early access · Opening to more people soon", and a refused account reads "Silsila is in early access and not open to new accounts yet."
- **The name's meaning** in Devanagari did not sit well in the footer. It is a dictionary entry in English now.
- **The maker's credit:** "Made with ❤️" with the owner's GitHub, LinkedIn and portfolio (the owner's links).

## 3. Tests

- The landing's e2e journey still holds: the h1, the three steps, the bar, axe, a phone's width, and Sign in.
- Checked by hand at 1280×800 and 390×844: no console error, axe clean, no sideways scroll.

## 4. Owner steps

None. No migration.
