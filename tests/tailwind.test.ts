import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { compile } from 'tailwindcss';
import { describe, expect, it } from 'vitest';

/**
 * Tailwind is the way the UI is styled (WI-137; app.css, the hand-written layer, is gone since
 * 2026-12-06). These guards keep that true:
 * - the entry imports Tailwind and the tokens, and no hand-written stylesheet;
 * - no class in the stylesheets that remain that Tailwind would also make a utility (a `.w-40`
 *   or `.block` rule there would silently change the utility);
 * - the theme: Silsila's colours only.
 */
const ROOT = process.cwd();
const APP = join(ROOT, 'src/app');
const TW = join(ROOT, 'node_modules/tailwindcss');
const globals = readFileSync(join(APP, 'globals.css'), 'utf8');
// The stylesheets besides the CSS Modules (whose classes are renamed): the entry and the tokens.
const sheets = ['globals.css', 'design-tokens.css'].map((f) =>
  readFileSync(join(APP, f), 'utf8'),
);

async function tailwind() {
  // The real entry without the tokens: Tailwind, the variants and the theme.
  const css = globals.replace("@import './design-tokens.css';", '');
  return compile(css, {
    base: APP,
    loadStylesheet: async (id, base) => {
      const path =
        id === 'tailwindcss'
          ? join(TW, 'index.css')
          : id.startsWith('tailwindcss/')
            ? join(TW, id.slice('tailwindcss/'.length))
            : resolve(base, id);
      return { path, base: dirname(path), content: readFileSync(path, 'utf8') };
    },
  });
}
const utilities = (css: string) =>
  css.includes('@layer utilities')
    ? css.slice(css.indexOf('@layer utilities'))
    : '';

describe('Tailwind (WI-137)', () => {
  it('imports Tailwind and the tokens, and no hand-written stylesheet', () => {
    const lines = globals.split('\n').filter((l) => l.startsWith('@import'));
    expect(lines).toEqual([
      "@import 'tailwindcss';",
      "@import './design-tokens.css';",
    ]);
  });

  it('shares no class name between the stylesheets and the utilities', async () => {
    const css = sheets
      .join('\n')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/url\([^)]*\)/g, '');
    const classes = [
      ...new Set(
        [...css.matchAll(/([^{};]+)\{/g)]
          .filter((m) => !m[1].trim().startsWith('@'))
          .flatMap((m) =>
            [...m[1].matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)].map((c) => c[1]),
          ),
      ),
    ];
    const built = utilities((await tailwind()).build(classes));
    const shared = classes.filter((c) => built.includes(`.${c} {`));
    expect(shared).toEqual([]);
  });

  it('offers Silsila colours and not the default palette', async () => {
    const built = utilities(
      (await tailwind()).build([
        'bg-canvas',
        'text-ink',
        'text-meta',
        'border-divider',
        'bg-red-500',
        'text-gray-600',
      ]),
    );
    expect(built).toContain('background-color: var(--background)');
    expect(built).toContain('color: var(--text-muted)');
    expect(built).not.toContain('.bg-red-500');
    expect(built).not.toContain('.text-gray-600');
  });

  it('has the phone breakpoint (700px)', async () => {
    expect(utilities((await tailwind()).build(['phone:hidden']))).toContain(
      '@media (max-width: 700px)',
    );
  });
});
