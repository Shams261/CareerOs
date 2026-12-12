import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  clearToasts,
  onToast,
  publishToast,
  shownToasts,
} from '../src/components/toast';

/** WI-158: the Roadmap's small fixes, checked in their source where no runtime test reaches. */
const src = (f: string) => readFileSync(join(process.cwd(), 'src', f), 'utf8');

// WI-159 drew the item as Practice's lesson row (`item-list.tsx`, shared by both pages) and
// took the Schedule form and the page menu away; these checks follow the rule to its new file.
describe('studying changes nothing by itself (WI-158, F)', () => {
  it('copying the prompt or opening a reference never starts the item', () => {
    const list = src('features/roadmap/item-list.tsx');
    expect(list).not.toMatch(/autoStart|onCopy|startRef/);
    // Nothing marks an item started but Start itself (WI-159's polish: "Mark started" left the
    // ⋯, Start makes the goal and the session); copying the prompt never does.
    expect(list).not.toMatch(/value="start"/);
    expect(list).not.toMatch(/Mark started/);
    expect(src('features/roadmap/study-prompt.tsx')).not.toMatch(/onCopy/);
  });
  it('a reading is never told about a revision', () => {
    // No row says a revision is coming; a reading has no ladder (`ownsRevision`).
    expect(src('features/roadmap/item-list.tsx')).not.toMatch(
      /Revision 7 days/,
    );
    expect(src('features/roadmap/ladder.ts')).toMatch(
      /i\.practiceRole !== 'RESOURCE' && !i\.dsaProblemId/,
    );
    expect(src('features/roadmap/rows.ts')).toMatch(
      /itemLadder\(item, roadmap, today, user\.timezone\)/,
    );
  });
});

describe('small fixes on the Roadmap pages (WI-158, O and P)', () => {
  it('a failed or missing roadmap stays inside the Roadmap', () => {
    expect(existsSync(join(process.cwd(), 'src/app/roadmap/error.tsx'))).toBe(
      true,
    );
    expect(src('app/roadmap/not-found.tsx')).toMatch(/Back to Roadmap/);
    expect(src('app/roadmap/[id]/page.tsx')).toMatch(
      /<QuietBoundary name="Grill Me">\s*<Suspense/,
    );
  });
  it('the roadmap menu has its own name, and the phone targets their room', () => {
    // The one-item page menu is gone (WI-159, U); the roadmap's ⋯ names the roadmap.
    for (const page of ['app/roadmap/page.tsx', 'app/roadmap/[id]/page.tsx'])
      expect(src(page)).not.toMatch(/UtilityMenu/);
    const part = src('app/roadmap/[id]/page.tsx');
    expect(part).toMatch(
      /<MoreMenu label=\{`More for \$\{roadmap\.title\}`\}>/,
    );
    // The breadcrumb's two links and the parts' foot: previous, back and next.
    expect(part.match(/inline-flex min-h-11 items-center/g)?.length).toBe(5);
    expect(src('features/roadmap/study-prompt.tsx')).toMatch(/phone:min-h-11/);
  });
  it('one way to make an item a goal, with a 24-hour time; Done has its gap', () => {
    const list = src('features/roadmap/item-list.tsx');
    expect(list).not.toMatch(/Schedule/);
    expect(list).toMatch(/action=\{addToWeekAction\}/);
    // The one 24-hour field (WI-166): a browser's picker shows "02:30 PM" by its locale.
    expect(list).toMatch(/<TimeField name="startLocal" \/>/);
    expect(list).not.toMatch(/type="time"/);
    // The one word for finishing (WI-159's polish), its tick a little apart from it.
    expect(list).toMatch(
      /className=\{cn\(ACTION, 'gap-1\.5'\)\}\s*>\s*<Check size=\{15\} aria-hidden="true" \/> Done\s*</,
    );
    expect(list).not.toMatch(/Mark done/);
  });
  it('a paste of items is one statement inside the lock', () => {
    const service = src('features/roadmap/service.ts');
    const addItems = service.slice(
      service.indexOf('export async function addItems'),
      service.indexOf('async function ownedItem'),
    );
    expect(addItems).toMatch(/locked\(/);
    expect(addItems).toMatch(/createMany\(/);
    expect(addItems).not.toMatch(/roadmapItem\.create\(/);
  });
});

describe('one toast at a time (WI-158, N)', () => {
  afterEach(() => {
    clearToasts();
    vi.useRealTimers();
  });
  it('a new toast replaces the one before, and a floating answer can clear them', () => {
    vi.useFakeTimers();
    const told = vi.fn();
    const stop = onToast(told);
    publishToast('That is already one of this week’s goals.');
    publishToast('Keep it to 7 goals a week; remove one first.');
    expect(shownToasts().map((t) => t.message)).toEqual([
      'Keep it to 7 goals a week; remove one first.',
    ]);
    expect(told).toHaveBeenCalledTimes(2);
    clearToasts();
    expect(shownToasts()).toEqual([]);
    stop();
  });
  it('the floating outlet steps aside for a toast and clears toasts when it shows', () => {
    const outlet = src('components/feedback-outlet.tsx');
    expect(outlet).toMatch(/if \(floating\) clearToasts\(\)/);
    expect(outlet).toMatch(/onToast\(\(\) => setShown\(null\)\)/);
    expect(src('features/roadmap/item-list.tsx')).toMatch(
      /className=\{FLOAT\} floating/,
    );
  });
});
