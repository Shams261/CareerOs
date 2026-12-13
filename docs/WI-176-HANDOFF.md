# WI-176 handoff: the landing hero on a phone

Branch `feat/wi-176-phone-hero`, 2026-12-13. No migration. **Live:** merged as `7d077fd` on 2026-12-13, Render's deploy `success`.

## 1. The ask

After WI-175 went live, the owner asked for a phone layout of the hero ("then complete it; from now on the focus is on using it"). On a 390 phone the word was about 150 px wide in a strip 173 px tall.

## 2. What changed

- **The phone sees the middle 660 of the 1200 picture** (`phone:aspect-[660/400]`, `xMidYMid slice`), not the middle 900. At 390 wide the hero is about 236 px tall and the word about 300 px wide, twice as large; the flower at the vine's tip stays whole.
- **A phone has its own shorter vine:**
  - `GROW_VINES.phone`: from 306 to 894, 590 long, five leaves, measured as the wide one was with `output/ideas175/geometry.mjs` (`VINE=… LEAVES=5`);
  - its seed falls and its flower opens inside what a phone shows.
- **Two sets, one at a time.** The picture draws both sets: `data-set="wide"` is hidden on a phone, and `data-set="phone"` shows only there. The script grows the one the screen shows (`matchMedia('(max-width: 700px)')`).
- **Shared geometry.** The letters, the buds and the can are shared. `GROW_LETTERS` keeps only `x` and `mid`; each vine has its own `at` and `foot` for every letter.
- **The vine's waiting offset** reads the vine's own length (`--len` on the path; `globals.css`).
- **CLAUDE.md** marks WI-175 live (`a51c567`).

## 3. Checks

- The phone's frames as the hero grows and at rest (`output/proof176/`).
- The wide hero unchanged.
- The full gate.
