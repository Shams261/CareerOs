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
  sprintStartedOn: null,
  sprintDays: null,
  freshOn: null,
};
vi.mock('@/server/db', () => ({
  owner: async () => user,
  db: () => {
    throw new Error('Progress reads through its loader only.');
  },
}));
// The streak and this week can be read; this sprint so far and the earlier weeks cannot.
vi.mock('@/features/streak/service', () => ({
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
    bridgedYesterday: false,
    runs: [5],
    counted: ['2026-12-07', '2026-12-08', '2026-12-09'],
    bridged: [],
    week: [
      { day: '2026-12-07', dot: 'counted' },
      { day: '2026-12-08', dot: 'counted' },
      { day: '2026-12-09', dot: 'counted' },
    ],
    today: '2026-12-09',
    recordedByWeek: { '2026-12-07': 90 },
    thisWeek: { minutes: 90, attempts: 1, solved: 1, lessons: 0 },
  }),
}));
// One week's outcomes (the week Progress can close) can be read; the history's eight cannot.
vi.mock('@/features/week/page-data', () => ({
  // The week's routines count as goals since WI-178; none in this week.
  routineGoals: async () => [],
  weekGoals: async () => [
    { id: 'g1', listed: true, done: true },
    { id: 'g2', listed: true, done: false },
  ],
  weekOutcomes: async (_u: unknown, from: string, before: string) => {
    if (+new Date(before) - +new Date(from) > 7 * 86_400_000)
      throw new Error('weekGoal is unavailable');
    return [];
  },
  goalsDoneByWeek: async () => ({}),
}));
vi.mock('@/features/review/service', () => ({ reviewOf: async () => null }));
// WI-171: this sprint so far reads every kind of record (Jobs and Practice tables too).
vi.mock('@/features/sprint/page-data', () => ({
  sprintsFor: async () => [],
  sprintSoFar: async () => {
    throw new Error('JobActivity is unavailable');
  },
}));
import Progress from '../src/app/progress/page';
import {
  SprintSoFarSection,
  SprintsSection,
} from '../src/features/sprint/sections';
import { progressPage } from '../src/features/progress/page-data';
import {
  EarlierWeeks,
  FunnelSection,
  ProgressSection,
  SECTION_FAILED,
  TicketBook,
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
 * WI-156 (ARCH-4, ARCH-14): Progress reads through one loader, and this sprint so far (the
 * season's line until WI-171) and the earlier weeks are sections of their own. A failing sprint
 * (it reads Jobs and Practice tables) or a failing history no longer takes the streak and this
 * week with it.
 */
describe('Progress is made of parts that fail alone (WI-156)', () => {
  const now = new Date('2026-12-09T17:00:00Z');

  it('the loader reads the streak and this week only, so a failing sprint cannot fail it', async () => {
    const v = await progressPage(user, now);
    expect(v.headline).toBe('Day 3');
    expect(v.openLine).toBe('Today counts.');
    // WI-157: the week's one number, the time as one line, the run's history.
    expect(v.number.line).toBe('1 of 2 goals · 3 of 7 days counted');
    expect(v.recorded).toBe('1h 30m recorded');
    expect(v.runs).toBe('Runs since 7 Dec: 5 days · now 3');
    expect(v.dots).toBeNull();
    // A Wednesday with last week holding nothing to close: the page only reads.
    expect(v.close).toBeNull();
  });

  it('the page puts this sprint so far and the earlier weeks each in a section of their own', async () => {
    const page = await Progress({ searchParams: Promise.resolve({}) });
    const sections = [...walk(page)].filter((e) => e.type === ProgressSection);
    expect(
      sections.map((e) => {
        const props = e.props as { name: string; children: ReactElement };
        return [props.name, props.children.type];
      }),
    ).toEqual([
      // WI-171: the stretch since the last Start fresh as live bubbles, in the season's place.
      ['This sprint so far', SprintSoFarSection],
      // WI-179: the Big 3 tickets of the last eight weeks, a part that fails alone too.
      ['Ticket book', TicketBook],
      ['Earlier weeks', EarlierWeeks],
      // WI-169: the sprints kept at Start fresh.
      ['Sprints', SprintsSection],
      // WI-161: the job search's funnel, moved from Jobs, while Jobs is on.
      ['Job search', FunnelSection],
    ]);
  });

  it('a section streams on its own and shows one quiet line when it fails', async () => {
    const section = ProgressSection({
      name: 'This sprint so far',
      children: 'grid',
    }) as ReactElement<{
      name: string;
      fallback: ReactElement<{ children: ReactNode[] }>;
      children: ReactElement;
    }>;
    expect(section.type).toBe(QuietBoundary);
    expect(section.props.children.type).toBe(Suspense);
    expect(section.props.fallback.props.children).toEqual([
      'This sprint so far',
      ': ',
      SECTION_FAILED,
    ]);
    // The failures reach the section's boundary, not the page.
    await expect(SprintSoFarSection({ user, now })).rejects.toThrow(
      'JobActivity',
    );
    await expect(EarlierWeeks({ user, now })).rejects.toThrow('weekGoal');
  });
});
