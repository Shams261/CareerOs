import { describe, expect, it } from 'vitest';
import {
  carryTo,
  closeWeekState,
  closeWeekWindow,
  type WeekToClose,
} from '../src/features/week/close';
import {
  bestsList,
  daysIn,
  dotWords,
  earlierWeekLine,
  recordedLine,
  runHistory,
  seasonLine,
  weekNumber,
} from '../src/features/progress/domain';
import {
  bridgeWaiting,
  streakState,
  type DayFact,
} from '../src/features/streak/domain';
import { shiftDay } from '../src/lib/day';

/**
 * WI-157 (ADR-039): Progress closes the week. The rules the card, the week's one number and the
 * history rest on, pinned without a database; the records are in
 * progress-close-database.test.ts.
 */
const zone = 'America/Toronto';
/** A wall time in Toronto in December (UTC-5). */
const at = (day: string, time: string) => new Date(`${day}T${time}:00-05:00`);
const week = (over: Partial<WeekToClose> = {}): WeekToClose => ({
  closed: false,
  started: false,
  total: 6,
  done: 4,
  daysCounted: 5,
  ...over,
});
const state = (now: Date, w = week(), thisWeekGoals = 3) =>
  closeWeekState({ now, zone, week: w, thisWeekGoals });

describe('when Close the week shows (the owner’s decision 2 of 2026-12-07)', () => {
  it('from Sunday 17:00 it closes this week; before then, last week', () => {
    expect(closeWeekWindow(at('2026-12-06', '16:59'), zone)).toMatchObject({
      week: '2026-11-23',
      evening: false,
    });
    expect(closeWeekWindow(at('2026-12-06', '17:00'), zone)).toMatchObject({
      week: '2026-11-30',
      thisWeek: '2026-11-30',
      evening: true,
    });
    // 23:30 on Sunday is Monday in UTC: still the Sunday evening.
    expect(
      closeWeekWindow(new Date('2026-12-07T04:30:00Z'), zone),
    ).toMatchObject({ today: '2026-12-06', evening: true });
  });

  it('Sunday 20:00 with the week open: the card, its new goals for next week', () => {
    expect(state(at('2026-12-06', '20:00'))).toEqual({
      kind: 'close',
      week: '2026-11-30',
      next: '2026-12-07',
      evening: true,
    });
    // Before 17:00 the week is still on: nothing to close (last week was closed).
    expect(state(at('2026-12-06', '16:00'), week({ closed: true }))).toBeNull();
  });

  it('Monday or later with last week open: the card leads the page', () => {
    for (const day of ['2026-12-07', '2026-12-09', '2026-12-13'])
      expect(state(at(day, '09:00'))).toEqual({
        kind: 'close',
        week: '2026-11-30',
        next: '2026-12-07',
        evening: false,
      });
  });

  it('a week with nothing in it has nothing to close', () => {
    const empty = week({ total: 0, done: 0, daysCounted: 0 });
    expect(state(at('2026-12-09', '09:00'), empty)).toBeNull();
    // An answer saved, or a single day that counted, is enough to close it.
    expect(
      state(at('2026-12-09', '09:00'), { ...empty, started: true }),
    ).toMatchObject({ kind: 'close' });
    expect(
      state(at('2026-12-09', '09:00'), { ...empty, daysCounted: 1 }),
    ).toMatchObject({ kind: 'close' });
  });

  it('once closed: a short line that Sunday evening and the Monday after, then nothing', () => {
    const closed = week({ closed: true });
    expect(state(at('2026-12-06', '21:00'), closed)).toEqual({
      kind: 'closed',
      week: '2026-11-30',
      done: 4,
      total: 6,
    });
    expect(state(at('2026-12-07', '09:00'), closed)).toEqual({
      kind: 'closed',
      week: '2026-11-30',
      done: 4,
      total: 6,
    });
    expect(state(at('2026-12-08', '09:00'), closed)).toBeNull();
  });

  it('Monday, last week closed and no goals yet: one line to choose them', () => {
    expect(state(at('2026-12-07', '09:00'), week({ closed: true }), 0)).toEqual(
      { kind: 'choose', week: '2026-12-07' },
    );
    // Nothing to close counts as closed; a Tuesday has no such line.
    const empty = week({ total: 0, done: 0, daysCounted: 0 });
    expect(state(at('2026-12-07', '09:00'), empty, 0)).toMatchObject({
      kind: 'choose',
    });
    expect(state(at('2026-12-08', '09:00'), empty, 0)).toBeNull();
    // Last week still open comes first.
    expect(state(at('2026-12-07', '09:00'), week(), 0)).toMatchObject({
      kind: 'close',
    });
  });

  it('carries a goal to the week the owner is in; on its own Sunday evening, to next week', () => {
    expect(carryTo('2026-11-30', at('2026-12-06', '16:00'), zone)).toBeNull();
    expect(carryTo('2026-11-30', at('2026-12-06', '17:00'), zone)).toBe(
      '2026-12-07',
    );
    expect(carryTo('2026-11-30', at('2026-12-08', '09:00'), zone)).toBe(
      '2026-12-07',
    );
    // A week two back is carried to this one, never to the week after it.
    expect(carryTo('2026-11-23', at('2026-12-08', '09:00'), zone)).toBe(
      '2026-12-07',
    );
    expect(carryTo('2026-12-07', at('2026-12-08', '09:00'), zone)).toBeNull();
  });
});

describe('the week’s one number and its words (decision 1, O, K, UX-13)', () => {
  const dots = (...d: string[]) =>
    d.map((dot, i) => ({
      day: shiftDay('2026-11-30', i),
      dot: dot as 'counted' | 'bridged' | 'none' | 'open' | 'ahead',
    }));

  it('says "4 of 6 goals · 5 of 7 days counted", each goal once', () => {
    const goals = [
      ...Array.from({ length: 4 }, () => ({ listed: true, done: true })),
      { listed: true, done: false },
      { listed: true, done: false },
      // A goal for one day only is not one of the week's goals.
      { listed: false, done: true },
    ];
    const w = dots(
      'counted',
      'bridged',
      'counted',
      'counted',
      'counted',
      'none',
      'counted',
    );
    expect(weekNumber(goals, w)).toEqual({
      goals: { done: 4, total: 6 },
      counted: 5,
      line: '4 of 6 goals · 5 of 7 days counted',
    });
    expect(weekNumber([], dots('counted')).line).toBe('1 of 7 days counted');
    expect(weekNumber([{ listed: true, done: false }], []).line).toBe(
      '0 of 1 goal · 0 of 7 days counted',
    );
  });

  it('says the time as one line, and an empty week plainly', () => {
    expect(recordedLine(976)).toBe('16h 16m recorded');
    expect(recordedLine(30)).toBe('30 min recorded');
    expect(recordedLine(0)).toBe('Nothing recorded yet this week');
  });

  it('writes the dots that are not plain from a filled one, in words', () => {
    expect(dotWords(dots('counted', 'bridged', 'counted', 'open'))).toBe(
      'Tue brought back with a point',
    );
    expect(
      dotWords(dots('none', 'counted', 'bridged', 'none', 'none', 'open')),
    ).toBe('Wed brought back with a point · Mon, Thu and Fri did not count');
    expect(dotWords(dots('counted', 'counted', 'open', 'ahead'))).toBeNull();
  });

  it('keeps Bring it back disabled with its reason until today counts', () => {
    expect(bridgeWaiting({ todayCounts: false, todayMinutes: 0 })).toBe(
      'Available once today counts: 0 of 25 min',
    );
    expect(bridgeWaiting({ todayCounts: false, todayMinutes: 40 })).toBe(
      'Available once today counts: 25 of 25 min',
    );
    expect(bridgeWaiting({ todayCounts: true, todayMinutes: 30 })).toBeNull();
  });
});

describe('the chain’s history (T, U)', () => {
  const TODAY = '2026-12-10';
  const work: DayFact = { minutes: 30, logged: 0 };
  /** Days counted back from today: 1 is yesterday. */
  const days = (...back: number[]) =>
    new Map(back.map((n) => [shiftDay(TODAY, -n), work]));
  const range = (from: number, to: number) =>
    Array.from({ length: to - from + 1 }, (_, i) => from + i);

  it('keeps each run that ended, and the days a point kept', () => {
    // 20 days, a gap, 9 days, a gap, then 3 with yesterday's gap bridged.
    const facts = days(...range(0, 1), ...range(3, 11), ...range(13, 32));
    const s = streakState({
      facts,
      repairs: new Set([shiftDay(TODAY, -2)]),
      today: TODAY,
    });
    expect(s.runs).toEqual([20]);
    expect(s.current).toBe(11);
    expect(s.bridged).toEqual([shiftDay(TODAY, -2)]);
    expect(s.bridgedYesterday).toBe(false);
    expect(s.counted).toHaveLength(31);
    const y = streakState({
      facts: days(0, 2, 3),
      repairs: new Set([shiftDay(TODAY, -1)]),
      today: TODAY,
    });
    expect(y).toMatchObject({ current: 3, bridgedYesterday: true, runs: [] });
  });

  it('says the runs since the first day, the last five at most', () => {
    expect(
      runHistory({ since: '2026-10-26', runs: [20, 9], current: 10 }),
    ).toBe('Runs since 26 Oct: 20 days · 9 days · now 10');
    expect(runHistory({ since: '2026-10-26', runs: [1], current: 0 })).toBe(
      'Runs since 26 Oct: 1 day',
    );
    expect(
      runHistory({ since: '2026-10-26', runs: [1, 2, 3, 4, 5, 6], current: 2 }),
    ).toBe(
      'Runs since 26 Oct: … · 2 days · 3 days · 4 days · 5 days · 6 days · now 2',
    );
    // No run has ended yet: the headline says it all.
    expect(
      runHistory({ since: '2026-10-26', runs: [], current: 4 }),
    ).toBeNull();
    expect(runHistory({ since: null, runs: [], current: 0 })).toBeNull();
  });

  it('lists the bests only once they are more than zero', () => {
    expect(bestsList({ longestRun: 0, counted: [], goalsByWeek: {} })).toEqual(
      [],
    );
    expect(
      bestsList({
        longestRun: 20,
        counted: [
          '2026-11-23',
          '2026-11-24',
          '2026-11-30',
          '2026-12-01',
          '2026-12-02',
        ],
        goalsByWeek: { '2026-11-23': 3, '2026-11-30': 5 },
      }),
    ).toEqual([
      '20 days in a row',
      '3 days counted in one week',
      '5 goals done in one week',
    ]);
    expect(
      bestsList({ longestRun: 1, counted: ['2026-12-07'], goalsByWeek: {} }),
    ).toEqual(['1 day in a row', '1 day counted in one week']);
    expect(
      daysIn(['2026-11-29', '2026-11-30', '2026-12-06'], '2026-11-30'),
    ).toBe(2);
  });

  it('says the season in one line from the first day with a session', () => {
    const cell = (day: string, sessions: number, future = false) => ({
      day,
      sessions,
      future,
    });
    expect(
      seasonLine([
        [
          cell('2026-10-26', 0),
          cell('2026-10-27', 2),
          cell('2026-10-28', 0),
          cell('2026-10-29', 3),
          cell('2026-10-30', 0, true),
        ],
      ]),
    ).toBe('Since 27 Oct · 3 days · 5 sessions');
    expect(seasonLine([[cell('2026-10-26', 0)]])).toBeNull();
  });

  it('writes an earlier week as one row, zeros left out', () => {
    expect(
      earlierWeekLine({
        weekStart: '2026-11-23',
        total: 5,
        done: 3,
        carried: 1,
        dropped: 1,
        days: 6,
      }),
    ).toBe('23 – 29 Nov · 3 of 5 goals · 1 carried · 1 dropped · 6 of 7 days');
    expect(
      earlierWeekLine({
        weekStart: '2026-11-30',
        total: 0,
        done: 0,
        carried: 0,
        dropped: 0,
        days: 2,
      }),
    ).toBe('30 Nov – 6 Dec · 2 of 7 days');
  });
});
