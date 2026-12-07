import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { itemHref, problemHref, weekHref } from '../src/lib/item-href';

/**
 * One way to write a roadmap item's address (WI-147, ADR-032; enforced since WI-158, ARCH-10):
 * `itemHref` decides between the roadmap week and Practice by the roadmap's key and surface, so
 * a link built by hand goes stale the day the switch moves. Like the boundary checks, a new
 * hand-built item or week link fails here; the files listed may keep theirs, and the list may
 * only shrink.
 */
const SRC = join(process.cwd(), 'src');
function walk(dir: string, out: string[] = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (name === 'generated') continue;
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(name)) out.push(p);
  }
  return out;
}
const HAND_BUILT = [
  /`[^`]*#item-\$\{/, // an item's anchor in a link
  /`[^`]*\?from=\$\{/, // a problem reached from its item
  /`\/dsa\/learn\/\$\{/, // a Practice lesson
  /section=\$\{encodeURIComponent/, // a roadmap week
];
const ALLOWED: Record<string, string> = {
  'lib/item-href.ts': 'the one definition',
  // Practice's own pages: they exist only while Practice presents the curriculum.
  'app/dsa/page.tsx': 'Practice links to its own lessons',
  'features/dsa/practice-view.ts': 'Practice links to its own lessons',
  'features/dsa/lesson-list.tsx': 'a lesson page replaces its own address',
  // A command's `press` names the row on the page, not an address.
  'features/command/service.ts': 'DOM selectors of an open item',
};

describe('roadmap item links (WI-158, ARCH-10)', () => {
  it('are built by itemHref, weekHref or problemHref only', () => {
    const offenders = walk(SRC)
      .map((f) => relative(SRC, f))
      .filter((f) => !(f in ALLOWED))
      .flatMap((f) =>
        readFileSync(join(SRC, f), 'utf8')
          .split('\n')
          .map((line, i) => ({ line, at: `${f}:${i + 1}` }))
          .filter(({ line }) => HAND_BUILT.some((re) => re.test(line)))
          .map(({ at, line }) => `${at} ${line.trim()}`),
      );
    expect(offenders).toEqual([]);
  });
  it('the allowed files still need their exception', () => {
    const stale = Object.keys(ALLOWED).filter(
      (f) =>
        !HAND_BUILT.some((re) =>
          readFileSync(join(SRC, f), 'utf8')
            .split('\n')
            .some((line) => re.test(line)),
        ),
    );
    expect(stale).toEqual([]);
  });
  it('agree on the addresses', () => {
    const item = { id: 'i1', roadmapId: 'r1', section: 'Week 1' };
    expect(weekHref('r1', 'Week 1')).toBe('/roadmap/r1?section=Week%201');
    expect(itemHref(item)).toBe('/roadmap/r1?section=Week%201#item-i1');
    expect(itemHref(item, 'all')).toBe(
      '/roadmap/r1?section=Week%201&show=all#item-i1',
    );
    expect(problemHref({ id: 'i1', dsaProblemId: 'p1' })).toBe(
      '/dsa/p1?from=i1',
    );
    expect(
      itemHref({
        ...item,
        practiceRole: 'CONCEPT',
        roadmap: { key: 'dsa-patterns', surface: 'PRACTICE' },
      }),
    ).toBe('/dsa/learn/i1');
  });
});
