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

describe('studying changes nothing by itself (WI-158, F)', () => {
  it('copying the prompt or opening a reference never starts the item', () => {
    const body = src('features/roadmap/item-body.tsx');
    expect(body).not.toMatch(/autoStart|onCopy|startRef/);
    // Start is one explicit press in the item's menu, nowhere else.
    expect(body.match(/value="start"/g)).toHaveLength(1);
    expect(body).toMatch(/value="start">\s*Mark started/);
    expect(src('features/roadmap/study-prompt.tsx')).not.toMatch(/onCopy/);
  });
  it('a reading is never told about a revision', () => {
    const body = src('features/roadmap/item-body.tsx');
    // Both places that say it ask the row first (`revisable`, computed by the page).
    expect(body.match(/Revision 7 days after done/g)).toHaveLength(2);
    expect(
      body.match(/row\.revises && !practice && status !== 'DONE'/g),
    ).toHaveLength(2);
    expect(src('app/roadmap/[id]/page.tsx')).toMatch(
      /revises: revisable\(item\.practiceRole\)/,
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
  it('the page menu has its own name, and the phone targets their room', () => {
    for (const page of ['app/roadmap/page.tsx', 'app/roadmap/[id]/page.tsx'])
      expect(src(page)).toMatch(/<UtilityMenu label="Roadmap options">/);
    const week = src('app/roadmap/[id]/page.tsx');
    expect(week).toMatch(/look:inline-flex look:min-h-11/);
    // The weeks' foot: previous, back and next.
    expect(week.match(/inline-flex min-h-11 items-center/g)?.length).toBe(3);
    expect(src('features/roadmap/study-prompt.tsx')).toMatch(/phone:min-h-11/);
  });
  it('Schedule says Add goal with 24-hour times; Mark done has its gap', () => {
    const form = src('features/schedule/target-form.tsx');
    expect(form).toMatch(/>Add goal</);
    expect(form).not.toMatch(/Add to the plan/);
    expect(form).toMatch(/clock24/);
    expect(
      src('features/roadmap/item-body.tsx').match(/'gap-1\.5'/g),
    ).toHaveLength(2);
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
    expect(src('features/roadmap/week-items.tsx')).toMatch(
      /className=\{FLOAT\} floating/,
    );
  });
});
