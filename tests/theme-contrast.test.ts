import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * WI-170 (ADR-045): the trail-poster palette keeps every text colour readable (WCAG AA, 4.5:1)
 * on the surfaces it sits on, in both themes. Read from the tokens file, so a later change to a
 * colour is checked too.
 */
const css = readFileSync('src/app/design-tokens.css', 'utf8');
const block = (selector: string) => {
  const start = css.indexOf(`${selector} {`);
  return css.slice(start, css.indexOf('\n}', start));
};
const tokens = (text: string) =>
  Object.fromEntries(
    [...text.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-f]{6});/gi)].map((m) => [
      m[1],
      m[2],
    ]),
  );
const light = tokens(block(':root'));
const dark = { ...light, ...tokens(block('.dark')) };

const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

const TEXT = [
  'text-primary',
  'text-secondary',
  'text-muted',
  'primary',
  'success',
  'warning',
  'danger',
  'info',
];
const GROUNDS = ['background', 'surface', 'surface-2'];
const SOFT: [string, string][] = [
  ['primary', 'primary-soft'],
  ['success', 'success-soft'],
  ['warning', 'warning-soft'],
  ['danger', 'danger-soft'],
  ['info', 'info-soft'],
  ['text-on-brand', 'primary'],
];

describe.each([
  ['light', light],
  ['dark', dark],
])('the %s theme', (_, t) => {
  it.each(TEXT.flatMap((fg) => GROUNDS.map((bg) => [fg, bg])))(
    '%s on %s is at least 4.5:1',
    (fg, bg) => {
      expect(ratio(t[fg], t[bg])).toBeGreaterThanOrEqual(4.5);
    },
  );
  it.each(SOFT)('%s on %s is at least 4.5:1', (fg, bg) => {
    expect(ratio(t[fg], t[bg])).toBeGreaterThanOrEqual(4.5);
  });
});

describe('the token files', () => {
  it('keep design-tokens.json in step with design-tokens.css', async () => {
    const json = JSON.parse(
      readFileSync('src/assets/design-tokens.json', 'utf8'),
    ) as {
      light: Record<string, string>;
      dark: Record<string, string>;
    };
    const own = tokens(block('.dark'));
    for (const [k, v] of Object.entries(light))
      expect(json.light[k], k).toBe(v);
    for (const [k, v] of Object.entries(own)) expect(json.dark[k], k).toBe(v);
  });
  it("keeps a field's edge visible on a card in both themes (3:1)", () => {
    expect(ratio(light['border-strong'], light.surface)).toBeGreaterThanOrEqual(
      3,
    );
    expect(ratio(dark['border-strong'], dark.surface)).toBeGreaterThanOrEqual(
      3,
    );
  });
  it('keeps the poster outline visible on cards in both themes (3:1)', () => {
    expect(ratio(light.outline, light.surface)).toBeGreaterThanOrEqual(3);
    expect(ratio(dark.outline, dark.surface)).toBeGreaterThanOrEqual(3);
  });
});
