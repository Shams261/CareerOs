import { describe, expect, it } from 'vitest';
import {
  doneBanner,
  forDay,
  homeHero,
  untimedGoals,
} from '@/features/today/home-goals';
import type { WeekGoalView } from '@/features/week/page-data';

/**
 * WI-152: Home's rules. Which goals of the week sit on a day without a time, which of its
 * four states the top of Today is in, and the one acknowledgement a finished goal gets.
 */
const zone = 'America/Toronto';
const today = '2026-12-04';
const tomorrow = '2026-12-05';
const at = (time: string, day = today) => new Date(`${day}T${time}:00-05:00`);

const goal = (over: Partial<WeekGoalView> = {}): WeekGoalView => ({
  id: 'g1',
  title: 'Finish five maths questions',
  kind: 'own',
  big: null,
  routine: false,
  movedFrom: null,
  target: null,
  href: null,
  source: 'Your own',
  category: null,
  listed: true,
  day: today,
  durationMinutes: 25,
  progress: null,
  unit: null,
  loggedToday: 0,
  lastLogged: null,
  done: false,
  completedAt: null,
  settledAt: null,
  carried: false,
  ordering: 1,
  occurrences: [],
  ...over,
});
const occurrence = (status: string, day = today) => ({
  blockId: 'b1',
  day,
  start: at('16:00', day),
  end: at('16:25', day),
  status,
});
const five = (done: number) => ({ done, target: 5, left: 5 - done });

describe('the goals of a day without a time (WI-152)', () => {
  const ids = (goals: WeekGoalView[], day = today, isToday = true) =>
    untimedGoals(goals, day, zone, isToday).map((g) => g.id);

  it('lists a goal set for the day, and leaves one that waits at a time to the list', () => {
    expect(ids([goal()])).toEqual(['g1']);
    expect(ids([goal({ occurrences: [occurrence('PLANNED')] })])).toEqual([]);
    expect(ids([goal({ occurrences: [occurrence('IN_PROGRESS')] })])).toEqual(
      [],
    );
    expect(ids([goal({ day: tomorrow })])).toEqual([]);
    expect(ids([goal({ day: null })])).toEqual([]);
  });

  it('keeps an unfinished goal for today after its session has ended', () => {
    // Five questions, one session behind them and nothing logged yet: still today's to finish.
    const worked = goal({
      progress: five(0),
      unit: 'questions',
      occurrences: [occurrence('COMPLETED')],
    });
    expect(ids([worked])).toEqual(['g1']);
    // Started from the week's list: the goal has no day of its own, but it is today's.
    expect(ids([{ ...worked, day: null }])).toEqual(['g1']);
    expect(forDay({ ...worked, day: null }, today)).toBe(true);
    expect(forDay({ ...worked, day: null }, tomorrow)).toBe(false);
  });

  it('keeps today’s work in view after the rest moved to another day', () => {
    const moved = goal({
      day: tomorrow,
      progress: five(2),
      loggedToday: 2,
      occurrences: [occurrence('COMPLETED')],
    });
    expect(ids([moved])).toEqual(['g1']);
    // Tomorrow's page lists it as waiting there.
    expect(ids([moved], tomorrow, false)).toEqual(['g1']);
    // Nothing was done on it today: it is tomorrow's alone.
    expect(ids([{ ...moved, loggedToday: 0, occurrences: [] }])).toEqual([]);
  });

  it('shows a finished goal once: on the list when it has a row there, else here', () => {
    const done = goal({ done: true, completedAt: at('17:00') });
    expect(ids([done])).toEqual(['g1']);
    expect(ids([{ ...done, occurrences: [occurrence('COMPLETED')] }])).toEqual(
      [],
    );
    // A problem's goal is shown through its problem; only the owner's own stays by its work.
    expect(ids([{ ...done, day: null, kind: 'problem' }])).toEqual([]);
    expect(ids([{ ...done, day: null }])).toEqual(['g1']);
  });
});

describe('the four states of Today’s top (WI-152)', () => {
  const base = {
    launcher: 'done' as const,
    passed: [],
    untimed: [],
    today,
    planned: 0,
  };

  it('a session in hand, or a goal that is on or next, keeps the launcher', () => {
    for (const launcher of ['running', 'current', 'next'] as const)
      expect(
        homeHero({ ...base, launcher, passed: [{ id: 'b0' }], planned: 2 }),
      ).toEqual({ kind: 'launcher' });
  });

  it('then a goal whose planned time has passed, the earliest first', () => {
    expect(
      homeHero({
        ...base,
        launcher: 'reconcile',
        passed: [{ id: 'b1' }, { id: 'b2' }],
        untimed: [goal()],
        planned: 3,
      }),
    ).toEqual({ kind: 'passed', blockId: 'b1' });
  });

  it('then a goal for today with no time, skipping what is done or moved', () => {
    const moved = goal({ id: 'moved', day: tomorrow, loggedToday: 2 });
    const done = goal({ id: 'done', done: true });
    expect(
      homeHero({ ...base, untimed: [done, moved, goal()], planned: 2 }),
    ).toEqual({ kind: 'goal', goalId: 'g1' });
    expect(homeHero({ ...base, untimed: [done, moved], planned: 1 })).toEqual({
      kind: 'done',
    });
  });

  it('a goal moved past Sunday into next week is not today’s any more', () => {
    // 2026-12-06, a Sunday: Move to Monday carried the goal into next week, and the old row
    // stayed for today, so Home kept offering it as if nothing had moved.
    const carried = goal({
      id: 'carried',
      loggedToday: 2,
      settledAt: at('12:00'),
      progress: five(2),
    });
    expect(forDay(carried, today)).toBe(false);
    expect(homeHero({ ...base, untimed: [carried], planned: 0 })).toEqual({
      kind: 'empty',
    });
  });

  it('an empty day is empty, and a day with every answer is done', () => {
    expect(homeHero(base)).toEqual({ kind: 'empty' });
    expect(homeHero({ ...base, planned: 2 })).toEqual({ kind: 'done' });
  });
});

describe('the acknowledgement after a goal (WI-152)', () => {
  const now = at('17:05');
  const block = (over: Record<string, unknown> = {}) => ({
    id: 'b1',
    title: 'Graphs: BFS practice',
    status: 'COMPLETED',
    completedAt: at('17:00'),
    weekGoalId: null as string | null,
    minutes: 25,
    ...over,
  });
  const week = { total: 5, done: 2, left: 3, daysLeft: 3 };
  const input = {
    blocks: [],
    goals: [],
    now,
    today: { done: 1, planned: 3 },
    week,
  };

  it('names the specific work, where today stands and where the week stands', () => {
    expect(doneBanner({ ...input, blocks: [block()] })).toEqual({
      key: 'block:b1',
      title: 'Goal done: Graphs: BFS practice · 25 min',
      line: '1 of 3 goals today. This week: 2 of 5 goals · 3 days left.',
    });
  });

  it('says it once: nothing after ten minutes, and nothing for a goal not finished', () => {
    expect(
      doneBanner({ ...input, blocks: [block({ completedAt: at('16:50') })] }),
    ).toBeNull();
    expect(
      doneBanner({ ...input, blocks: [block({ status: 'SKIPPED' })] }),
    ).toBeNull();
    expect(doneBanner(input)).toBeNull();
  });

  it('acknowledges two of five as work logged, never as the goal being done', () => {
    const logged = goal({
      progress: five(2),
      unit: 'questions',
      loggedToday: 2,
      lastLogged: { at: at('17:02'), count: 2 },
    });
    const banner = doneBanner({ ...input, goals: [logged] })!;
    expect(banner.title).toBe(
      'Logged: Finish five maths questions · 2 of 5 questions · 3 left',
    );
    expect(banner.key).toMatch(/^log:g1:/);
    // The last three finish it.
    const finished = goal({
      done: true,
      completedAt: at('17:03'),
      progress: five(5),
      unit: 'questions',
      lastLogged: { at: at('17:03'), count: 3 },
    });
    expect(doneBanner({ ...input, goals: [finished] })!.title).toBe(
      'Goal done: Finish five maths questions · 5 of 5 questions',
    );
  });

  it('a session on an unfinished counted goal is work done, with where the count stands', () => {
    const open = goal({ progress: five(0), unit: 'questions' });
    expect(
      doneBanner({
        ...input,
        goals: [open],
        blocks: [block({ title: open.title, weekGoalId: 'g1' })],
      })!.title,
    ).toBe(
      'Worked on: Finish five maths questions · 25 min · 0 of 5 questions',
    );
  });

  it('a goal and its own occurrence are acknowledged once, by the goal', () => {
    const done = goal({ done: true, completedAt: at('17:01') });
    const banner = doneBanner({
      ...input,
      goals: [done],
      blocks: [block({ title: done.title, weekGoalId: 'g1' })],
    })!;
    expect(banner.key).toBe('goal:g1');
    expect(banner.title).toBe('Goal done: Finish five maths questions');
  });
});
