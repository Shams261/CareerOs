import { describe, expect, it, vi } from 'vitest';
import {
  Suspense,
  isValidElement,
  type ReactElement,
  type ReactNode,
} from 'react';

vi.mock('server-only', () => ({}));
const user = {
  id: 'u1',
  timezone: 'America/Toronto',
  practiceOn: true,
  jobsOn: true,
};
vi.mock('@/server/db', () => ({
  owner: async () => user,
  db: () => {
    throw new Error('Progress reads through its loader only.');
  },
}));
// The streak and this week can be read; the season and the earlier weeks cannot.
vi.mock('@/features/streak/service', () => ({
  SESSION_MINUTES: 5,
  streakFor: async () => ({
    current: 3,
    best: 3,
    points: 1,
    todayCounts: true,
    todayMinutes: 30,
    runningSince: null,
    broke: null,
    brokeMinutes: 0,
    since: '2026-12-07',
    lastCounted: '2026-12-09',
    idleDays: 0,
    canBridge: false,
    week: [],
    today: '2026-12-09',
    commitment: { done: 2, target: 5 },
    thisWeek: { minutes: 90, attempts: 1, solved: 1, lessons: 0 },
    bests: { streak: 3, longestSession: 45, fullestWeek: 4 },
  }),
}));
vi.mock('@/features/week/page-data', () => ({
  weekGoals: async () => [],
  weekHistory: async () => {
    throw new Error('weekGoal is unavailable');
  },
}));
vi.mock('@/features/look-back/service', () => ({
  seasonFor: async () => {
    throw new Error('JobActivity is unavailable');
  },
}));
import Progress from '../src/app/progress/page';
import { progressPage } from '../src/features/progress/page-data';
import {
  EarlierWeeks,
  ProgressSection,
  SECTION_FAILED,
  SeasonSection,
} from '../src/features/progress/sections';
import { QuietBoundary } from '../src/components/quiet-boundary';

/** Every element of a tree that is not rendered yet, depth first. */
function* walk(node: ReactNode): Generator<ReactElement> {
  if (Array.isArray(node)) for (const n of node) yield* walk(n);
  else if (isValidElement(node)) {
    yield node;
    yield* walk((node.props as { children?: ReactNode }).children);
  }
}

/**
 * WI-156 (ARCH-4, ARCH-14): Progress reads through one loader, and the season and the earlier
 * weeks are sections of their own. A failing season (it reads Jobs and Practice tables) or a
 * failing history no longer takes the streak and this week with it.
 */
describe('Progress is made of parts that fail alone (WI-156)', () => {
  const now = new Date('2026-12-09T17:00:00Z');

  it('the loader reads the streak and this week only, so a failing season cannot fail it', async () => {
    const v = await progressPage(user, now);
    expect(v.headline).toBe('Day 3');
    expect(v.openLine).toBe('Today counts.');
    expect(v.tiles).toEqual([
      ['1', 'solved'],
      ['1', 'attempt'],
      ['0', 'lessons done'],
      ['1h 30m', 'recorded'],
    ]);
    expect(v.bests).toMatchObject({
      since: '2026-12-07',
      longestSession: '45 min',
    });
  });

  it('the page puts the season and the earlier weeks each in a section of their own', async () => {
    const page = await Progress();
    const sections = [...walk(page)].filter((e) => e.type === ProgressSection);
    expect(
      sections.map((e) => {
        const props = e.props as { name: string; children: ReactElement };
        return [props.name, props.children.type];
      }),
    ).toEqual([
      ['Earlier weeks', EarlierWeeks],
      ['Your season', SeasonSection],
    ]);
  });

  it('a section streams on its own and shows one quiet line when it fails', async () => {
    const section = ProgressSection({
      name: 'Your season',
      children: 'grid',
    }) as ReactElement<{
      name: string;
      fallback: ReactElement<{ children: ReactNode[] }>;
      children: ReactElement;
    }>;
    expect(section.type).toBe(QuietBoundary);
    expect(section.props.children.type).toBe(Suspense);
    expect(section.props.fallback.props.children).toEqual([
      'Your season',
      ': ',
      SECTION_FAILED,
    ]);
    // The failures reach the section's boundary, not the page.
    await expect(SeasonSection({ user, now })).rejects.toThrow('JobActivity');
    await expect(EarlierWeeks({ user, now })).rejects.toThrow('weekGoal');
  });
});
