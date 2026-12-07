import { describe, expect, it, vi } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { isValidElement } from 'react';

vi.mock('server-only', () => ({}));
const { signedIn } = vi.hoisted(() => ({
  signedIn: {
    value: { id: 'u1', practiceOn: true, jobsOn: true } as Record<
      string,
      unknown
    >,
  },
}));
vi.mock('@/server/db', () => ({ owner: async () => signedIn.value }));
import { areaGate, areaOffTitle } from '../src/features/areas/gate';
import { AreaOff } from '../src/features/areas/off';

/**
 * WI-154 (ARCH-3): an area that is off is decided at the top of each of its pages, before any
 * loader. The layout's AreaOff hides the page, but Next renders a layout and its page in
 * parallel, so before this the page's loaders still ran, wrote and sent their data.
 */
describe('the area gate (WI-154)', () => {
  it('hands the owner on while an area is on, and the off page while it is off', async () => {
    signedIn.value = { id: 'u1', practiceOn: true, jobsOn: false };
    const on = await areaGate('practice');
    expect(on.off).toBeNull();
    expect(on.user).toBe(signedIn.value);
    const off = await areaGate('jobs');
    expect(off.user).toBeNull();
    expect(isValidElement(off.off)).toBe(true);
    expect(off.off).toMatchObject({ type: AreaOff, props: { area: 'jobs' } });
    // A row read before WI-153 has neither switch: both areas are on.
    signedIn.value = { id: 'u1' };
    expect((await areaGate('practice')).off).toBeNull();
    expect((await areaGate('jobs')).off).toBeNull();
    signedIn.value = { id: 'u1', practiceOn: false, jobsOn: true };
    expect((await areaGate('practice')).off).toMatchObject({
      props: { area: 'practice' },
    });
    expect(areaOffTitle('practice')).toEqual({ title: 'Practice' });
    expect(areaOffTitle('jobs')).toEqual({ title: 'Jobs' });
  });

  const pages = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) return pages(path);
      return name === 'page.tsx' ? [path] : [];
    });
  /** The body of an exported async function, from its signature to the matching brace. */
  const body = (source: string, signature: RegExp) => {
    const at = source.search(signature);
    if (at < 0) return null;
    // The parameters' type literal closes with `}) {`; the body opens after it.
    const open = source.indexOf(') {', at) + 2;
    let depth = 0;
    for (let i = open; i < source.length; i++) {
      if (source[i] === '{') depth++;
      if (source[i] === '}' && --depth === 0) return source.slice(open, i);
    }
    return null;
  };

  for (const [root, area] of [
    ['src/app/dsa', 'practice'],
    ['src/app/jobs', 'jobs'],
  ] as const)
    it(`every page under ${root} asks the gate before anything else it awaits`, () => {
      const found = pages(root);
      expect(found.length).toBeGreaterThan(0);
      for (const file of found) {
        const source = readFileSync(file, 'utf8');
        expect(source, file).not.toMatch(/\bowner\(\)/);
        for (const signature of [
          /export default async function \w+/,
          /export async function generateMetadata/,
        ]) {
          const code = body(source, signature);
          if (code === null) {
            // Only the metadata may be absent: then it is a static title.
            expect(signature.source, file).toContain('generateMetadata');
            continue;
          }
          const first = code.match(/await\s+([\w.]+\([^)]*\))/);
          expect(first?.[1], `${file}: ${signature.source}`).toBe(
            `areaGate('${area}')`,
          );
          // Off returns at once: the page, or the tab's title.
          const after = code.slice(code.indexOf(first![0]));
          expect(after, file).toMatch(
            /if \(gate\.off\) return (gate\.off|areaOffTitle\('\w+'\));/,
          );
        }
      }
    });
});
