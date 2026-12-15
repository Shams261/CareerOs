import { describe, expect, it } from 'vitest';
import {
  attemptFulfils,
  daysLeft,
  goalKind,
  goalLabel,
  goalProgress,
  inWeekDays,
  isWeekStart,
  lastWeekLine,
  ownGoalInput,
  progressWords,
  freeBigPlace,
  ticketFor,
  routineLine,
  routineWeek,
  unsettled,
  weekFact,
  weekLine,
} from '../src/features/week/domain';

/** This week's goals (WI-152, ADR-036): the pure rules. Monday 30 November 2026 is the week. */
describe('this week’s goals: the rules', () => {
  const WEEK = '2026-11-30';

  it('runs a week Monday to Sunday', () => {
    expect(isWeekStart(WEEK)).toBe(true);
    expect(isWeekStart('2026-12-01')).toBe(false);
    expect(inWeekDays(WEEK, '2026-12-06')).toBe(true);
    expect(inWeekDays(WEEK, '2026-12-07')).toBe(false);
    expect(inWeekDays(WEEK, '2026-11-29')).toBe(false);
  });

  it('needs only a title for the owner’s own goal, and never guesses a kind', () => {
    const g = ownGoalInput.parse({
      title: '  Practise English for 15 minutes ',
    });
    expect(g).toEqual({
      title: 'Practise English for 15 minutes',
      listed: true,
    });
    expect(g.category).toBeUndefined();
    expect(() => ownGoalInput.parse({ title: '   ' })).toThrow();
    // A count is optional; when given it is a whole number of at least one.
    expect(
      ownGoalInput.parse({
        title: 'Finish five maths questions',
        target: '5',
        targetUnit: 'questions',
        listed: 'false',
      }),
    ).toMatchObject({ target: 5, targetUnit: 'questions', listed: false });
    expect(() => ownGoalInput.parse({ title: 'x', target: '0' })).toThrow();
  });

  it('says what fulfils a problem’s goal, and keeps the two apart', () => {
    const two = { title: 'Two Sum', dsaProblemId: 'p1' };
    expect(goalLabel({ ...two, independent: false })).toBe('Practise Two Sum');
    expect(goalLabel({ ...two, independent: true })).toBe(
      'Solve Two Sum independently',
    );
    expect(
      goalLabel({
        title: 'Read chapter 4',
        dsaProblemId: null,
        independent: false,
      }),
    ).toBe('Read chapter 4');
    // "Practise" is met by any recorded attempt.
    for (const solved of ['YES', 'PARTIAL', 'NO'] as const)
      expect(attemptFulfils(false, solved)).toBe(true);
    // "Solve independently" needs an attempt solved on the owner's own.
    expect(attemptFulfils(true, 'YES')).toBe(true);
    expect(attemptFulfils(true, 'PARTIAL')).toBe(false);
    expect(attemptFulfils(true, 'NO')).toBe(false);
    expect(goalKind({ dsaProblemId: 'p', roadmapItemId: null })).toBe(
      'problem',
    );
    expect(goalKind({ dsaProblemId: null, roadmapItemId: 'i' })).toBe('item');
    expect(goalKind({ dsaProblemId: null, roadmapItemId: null })).toBe('own');
  });

  it('counts units done, carried and left', () => {
    expect(goalProgress({ target: null, startCount: 0 }, 3)).toBeNull();
    expect(goalProgress({ target: 5, startCount: 0 }, 2)).toEqual({
      done: 2,
      target: 5,
      left: 3,
    });
    // Carried into this week with two already done.
    expect(goalProgress({ target: 5, startCount: 2 }, 3)).toEqual({
      done: 5,
      target: 5,
      left: 0,
    });
    // Never more than the target.
    expect(goalProgress({ target: 5, startCount: 2 }, 9)?.done).toBe(5);
    expect(progressWords({ done: 2, target: 5 }, 'questions')).toBe(
      '2 of 5 questions',
    );
    expect(progressWords({ done: 2, target: 5 }, null)).toBe('2 of 5');
  });

  it('counts a week once per goal, with the days left (every goal is the week’s, WI-178)', () => {
    expect(daysLeft(WEEK, '2026-11-30')).toBe(7);
    expect(daysLeft(WEEK, '2026-12-04')).toBe(3);
    expect(daysLeft(WEEK, '2026-12-06')).toBe(1);
    expect(daysLeft(WEEK, '2026-12-07')).toBe(0);
    const goals = [
      { listed: true, done: true },
      { listed: true, done: false },
      { listed: true, done: false },
      // A goal that was once "for one day only" counts too since WI-178.
      { listed: false, done: true },
    ];
    const f = weekFact(goals, WEEK, '2026-12-04');
    expect(f).toEqual({ total: 4, done: 2, left: 2, daysLeft: 3 });
    expect(weekLine(f)).toBe('2 of 4 goals · 3 days left');
    expect(weekLine(weekFact(goals.slice(0, 1), WEEK, '2026-12-04'))).toBe(
      '1 of 1 goal',
    );
    expect(weekLine(weekFact([], WEEK, '2026-12-04'))).toBeNull();
    // A week that is over says its count without days.
    expect(weekLine(weekFact(goals, WEEK, '2026-12-08'))).toBe('2 of 4 goals');
  });

  it('asks Carry or Drop about every goal nobody finished or settled (WI-178)', () => {
    const at = new Date('2026-12-07T12:00:00Z');
    const goals = [
      { listed: true, done: true, settledAt: null },
      { listed: true, done: false, settledAt: null },
      { listed: true, done: false, settledAt: at },
      { listed: false, done: false, settledAt: null },
    ];
    expect(unsettled(goals)).toHaveLength(2);
    expect(lastWeekLine(goals)).toBe('Last week: 1 of 4 done. 2 left.');
    expect(lastWeekLine(goals.slice(0, 1))).toBeNull();
  });

  it('counts a routine as one goal of its week, done when all its days are (WI-178)', () => {
    const week = routineWeek([
      { routineKey: 'dsa', title: 'DSA practice', done: true },
      { routineKey: 'dsa', title: 'DSA practice', done: true },
      { routineKey: 'dsa', title: 'DSA practice', done: false },
      { routineKey: 'read', title: 'Read', done: true },
    ]);
    expect(week).toEqual([
      { title: 'DSA practice', days: 3, doneDays: 2, done: false },
      { title: 'Read', days: 1, doneDays: 1, done: true },
    ]);
    expect(routineLine(week[0])).toBe('DSA practice · 2 of 3 days');
    // Three own goals and one routine read as four goals.
    const own = [{ done: true }, { done: false }, { done: false }];
    expect(weekLine(weekFact([...own, week[0]], WEEK, '2026-12-04'))).toBe(
      '1 of 4 goals · 3 days left',
    );
  });

  it('gives the first free place among the Big 3, and a ticket only for the moment (WI-179)', () => {
    expect(freeBigPlace([])).toBe(1);
    expect(freeBigPlace([1, 3])).toBe(2);
    expect(freeBigPlace([2, 1, 3])).toBeNull();
    const now = new Date('2026-12-04T15:00:00Z');
    const g = (
      big: number | null,
      done: boolean,
      minutesAgo: number | null,
    ) => ({
      id: `g${big}`,
      title: `Goal ${big}`,
      big,
      done,
      completedAt:
        minutesAgo == null ? null : new Date(+now - minutesAgo * 60_000),
    });
    // A goal that is not one of the Big 3 gives no ticket, however fresh.
    expect(ticketFor([g(null, true, 0)], now, 'America/Toronto')).toBeNull();
    // One done a minute ago gives its ticket; one done an hour ago does not.
    expect(
      ticketFor([g(1, true, 1), g(2, false, null)], now, 'America/Toronto'),
    ).toMatchObject({ title: 'Goal 1', done: 1, of: 2, week: false });
    expect(ticketFor([g(1, true, 60)], now, 'America/Toronto')).toBeNull();
    // Two of two is not the week's ticket: the week's ticket is all three.
    expect(
      ticketFor([g(1, true, 1), g(2, true, 2)], now, 'America/Toronto')!.week,
    ).toBe(false);
    expect(
      ticketFor(
        [g(1, true, 5), g(2, true, 4), g(3, true, 1)],
        now,
        'America/Toronto',
      ),
    ).toMatchObject({ title: 'Goal 3', week: true });
  });
});
