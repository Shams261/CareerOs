import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { compile } from 'tailwindcss';
import { describe, expect, it } from 'vitest';
import { TEXT_SIZES, cn } from '../src/lib/utils';
import { EYEBROW, ui } from '../src/components/ui/classes';

/**
 * One type scale (WI-168, the final audit's UX-4). Home and Goal were sized in rem, which no
 * other page was, so one role came out at eight sizes. The scale is the `@theme` text sizes in
 * globals.css (`text-row`, `text-card-title` …) and the role recipes in classes.ts; these guards
 * keep it so:
 * - no `text-[<n>rem]` or `text-[<n>em]` class in `src/`, but the exceptions named here;
 * - the scale's names are the ones Tailwind Merge knows (else `text-row` is read as a colour);
 * - the tokens build, and two of them step down on a phone.
 */
const ROOT = process.cwd();
const SRC = join(ROOT, 'src');

/**
 * Sizes relative to the text around them, not a role: they follow whatever they sit in.
 * Each is the file and the classes it may hold, so a new one still fails.
 */
const RELATIVE: Record<string, string[]> = {
  // Rumi's sleeping "z"s grow from his own size as they rise.
  'src/features/agent/classes.ts': ['text-[1.2em]', 'text-[1.45em]'],
  // Code inside a sentence of Rumi's answer, a touch smaller than the sentence it is in.
  'src/features/agent/chat.tsx': ['text-[0.92em]'],
};

/** WI-168: Practice and Roadmap are on the scale too; nothing is waiting. */
const PENDING: string[] = [];

const REM = /(?<![\w-])text-\[(?:length:)?-?\d*\.?\d+r?em\]/g;

function walk(dir: string, out: string[] = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (name === 'generated') continue;
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(name)) out.push(p);
  }
  return out;
}

describe('one type scale (WI-168)', () => {
  it('has no rem or em text size in src/ but the named exceptions', () => {
    const found: string[] = [];
    for (const file of walk(SRC)) {
      const path = relative(ROOT, file).split('\\').join('/');
      if (PENDING.some((d) => path.startsWith(d))) continue;
      const allowed = RELATIVE[path] ?? [];
      for (const m of readFileSync(file, 'utf8').matchAll(REM))
        if (!allowed.includes(m[0])) found.push(`${path}: ${m[0]}`);
    }
    expect(found).toEqual([]);
  });

  it('names each relative size where it still is', () => {
    for (const [path, classes] of Object.entries(RELATIVE)) {
      const text = readFileSync(join(ROOT, path), 'utf8');
      for (const c of classes) expect(text, path).toContain(c);
    }
  });

  it('gives Tailwind Merge the scale’s names, the same as the theme’s', () => {
    const globals = readFileSync(join(SRC, 'app/globals.css'), 'utf8');
    const theme = [
      ...new Set(
        [...globals.matchAll(/^\s*--text-([a-z0-9-]+?):/gm)]
          .map((m) => m[1])
          .filter((n) => !n.includes('--')),
      ),
    ];
    expect([...TEXT_SIZES].sort()).toEqual(theme.sort());
    // A size beside a colour keeps both, in `cn()` and in a look.
    expect(cn('text-row', 'text-meta')).toBe('text-row text-meta');
    expect(cn('text-small text-ink-2', 'text-row')).toBe('text-ink-2 text-row');
    expect(ui('look:text-label look:text-meta')).toBe(
      'look:text-label look:text-meta',
    );
  });

  it('draws the eyebrow as the scale’s label: 11.5px, 0.1em capitals', () => {
    expect(EYEBROW).toContain('look:text-label');
    expect(EYEBROW).toContain('look:tracking-[0.1em]');
    expect(EYEBROW).not.toMatch(/text-\[11px\]|tracking-\[2px\]/);
  });

  it('builds each role with its line height; the statement and the card title step down on a phone', async () => {
    const APP = join(SRC, 'app');
    const TW = join(ROOT, 'node_modules/tailwindcss');
    const globals = readFileSync(join(APP, 'globals.css'), 'utf8').replace(
      "@import './design-tokens.css';",
      '',
    );
    const built = (
      await compile(globals, {
        base: APP,
        loadStylesheet: async (id, base) => {
          const path =
            id === 'tailwindcss'
              ? join(TW, 'index.css')
              : id.startsWith('tailwindcss/')
                ? join(TW, id.slice('tailwindcss/'.length))
                : resolve(base, id);
          return {
            path,
            base: dirname(path),
            content: readFileSync(path, 'utf8'),
          };
        },
      })
    ).build(TEXT_SIZES.map((n) => `text-${n}`));
    for (const n of TEXT_SIZES) {
      expect(built).toContain(`.text-${n} {`);
      expect(built).toContain(`font-size: var(--text-${n});`);
      expect(built).toContain(`var(--text-${n}--line-height)`);
    }
    expect(built).toContain('--text-row: 15px;');
    expect(built).toMatch(
      /@media \(max-width: 700px\)[\s\S]*--text-statement: 20px;[\s\S]*--text-card-title: 17px;/,
    );
  });
});
