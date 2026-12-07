import { describe, expect, it } from 'vitest';
import {
  bridgeQuestion,
  brokeFact,
  dayRule,
  openDayLine,
  runHeadline,
  streakState,
} from '../src/features/streak/domain';
import {
  goalChangeRefused,
  goalWeek,
  inWeek,
  keepDoneTimes,
  weekOver,
} from '../src/features/week/domain';
import { kindName } from '../src/features/review/labels';
import { shiftDay } from '../src/lib/day';

/**
 * WI-156: the rules and the words the Progress and Weekly review fixes rest on. Pure, so they
 * are pinned here without a database; the records are in progress-bugs-database.test.ts.
 */
const zone = 'America/Toronto';
const at = (day: string, time = '10:00') => new Date(`${day}T${time}:00-05:00`);

describe('a finished goal is a fixed fact (WI-156, the owner’s rule of 2026-12-07)', () => {
  const open = { completedAt: null, settledAt: null };
  const done = { completedAt: at('2026-12-09'), settledAt: null };
  const on = (today: string, over = false) => ({ over, today, zone });

  it('Not done only on the owner’s day it was finished', () => {
    expect(goalChangeRefused(done, 'undo', on('2026-12-09'))).toBeNull();
    expect(goalChangeRefused(done, 'undo', on('2026-12-10'))).toBe(
      'This goal was finished on Wed 9 Dec; it stays done.',
    );
    // 23:30 on the Wednesday in Toronto is Thursday in UTC: still the Wednesday.
    const late = {
      completedAt: new Date('2026-12-10T04:30:00Z'),
      settledAt: null,
    };
    expect(goalChangeRefused(late, 'undo', on('2026-12-09'))).toBeNull();
    expect(goalChangeRefused(late, 'undo', on('2026-12-10'))).toMatch(
      'finished on Wed 9 Dec',
    );
  });

  it('a finished goal is never removed; an open one is', () => {
    expect(goalChangeRefused(done, 'remove', on('2026-12-09'))).toBe(
      'A finished goal can’t be removed.',
    );
    expect(
      goalChangeRefused(open, 'remove', on('2026-12-20', true)),
    ).toBeNull();
  });

  it('Done and Not done are refused once the week ended, or once carried or dropped', () => {
    expect(goalChangeRefused(open, 'done', on('2026-12-14', true))).toBe(
      'That week is over. Carry the goal to this week to finish it there.',
    );
    expect(goalChangeRefused(done, 'undo', on('2026-12-14', true))).toBe(
      'That week is over; its goals stay as they were.',
    );
    const settled = { completedAt: null, settledAt: at('2026-12-08') };
    expect(goalChangeRefused(settled, 'done', on('2026-12-09'))).toBe(
      'This goal was carried or dropped; it stays as it was.',
    );
    expect(goalChangeRefused(open, 'done', on('2026-12-09'))).toBeNull();
  });

  it('a week ends after its Sunday; a goal’s week is its own, or its review’s next', () => {
    expect(weekOver('2026-12-07', '2026-12-13')).toBe(false);
    expect(weekOver('2026-12-07', '2026-12-14')).toBe(true);
    expect(goalWeek({ weekStart: new Date('2026-12-07'), review: null })).toBe(
      '2026-12-07',
    );
    expect(
      goalWeek({
        weekStart: null,
        review: { weekStart: new Date('2026-11-30') },
      }),
    ).toBe('2026-12-07');
    // The same filter as before it moved out of the service (ARCH-14).
    expect(inWeek('u1', '2026-12-07')).toEqual({
      userId: 'u1',
      OR: [
        { weekStart: new Date('2026-12-07') },
        { weekStart: null, review: { weekStart: new Date('2026-11-30') } },
      ],
    });
  });

  it('Home offers no Not done on a time whose goal stays done', () => {
    const goal = (over: Partial<Parameters<typeof keepDoneTimes>[1][0]>) => ({
      id: 'g',
      kind: 'own' as const,
      progress: null,
      done: true,
      completedAt: at('2026-12-08'),
      settledAt: null,
      occurrences: [{ blockId: 'b', status: 'COMPLETED' }],
      ...over,
    });
    const blocks = [{ id: 'b', status: 'COMPLETED', weekGoalId: 'g' }];
    expect([...keepDoneTimes(blocks, [goal({})], on('2026-12-09'))]).toEqual([
      'b',
    ]);
    // The day it was finished it can still be taken back.
    expect(keepDoneTimes(blocks, [goal({})], on('2026-12-08')).size).toBe(0);
    // Another done time of the goal leaves the goal as it is: that reset is not refused.
    expect(
      keepDoneTimes(
        blocks,
        [
          goal({
            occurrences: [
              { blockId: 'b', status: 'COMPLETED' },
              { blockId: 'c', status: 'COMPLETED' },
            ],
          }),
        ],
        on('2026-12-09'),
      ).size,
    ).toBe(0);
    // A counted goal and a problem's goal follow their own records.
    expect(
      keepDoneTimes(blocks, [goal({ progress: { done: 3 } })], on('2026-12-09'))
        .size,
    ).toBe(0);
    expect(
      keepDoneTimes(blocks, [goal({ kind: 'problem' })], on('2026-12-09')).size,
    ).toBe(0);
  });
});

describe('the streak’s words (WI-156)', () => {
  const TODAY = '2026-11-26';
  const facts = (entries: [string, number, number?][]) =>
    new Map(
      entries.map(([day, minutes, logged = 0]) => [day, { minutes, logged }]),
    );

  it('E: the bridge asks what the day held, from the records', () => {
    expect(bridgeQuestion('2026-11-25', 20)).toBe(
      'Wed 25 Nov had 20 of 25 min. What got in the way?',
    );
    expect(bridgeQuestion('2026-11-25', 0)).toBe(
      'Nothing was recorded on Wed 25 Nov. What got in the way?',
    );
    expect(brokeFact('2026-11-25', 0)).toBe(
      'Nothing was recorded on Wed 25 Nov',
    );
    const s = streakState({
      facts: facts([
        [shiftDay(TODAY, -3), 30],
        [shiftDay(TODAY, -2), 30],
        [shiftDay(TODAY, -1), 20],
      ]),
      repairs: new Set(),
      today: TODAY,
    });
    expect(s.broke).toEqual({ day: '2026-11-25', was: 2 });
    expect(s.brokeMinutes).toBe(20);
    expect(s.since).toBe('2026-11-23');
  });

  it('H: the written rule names a goal, and a problem or lesson only while Practice is on', () => {
    expect(dayRule(false)).toBe('25 minutes, or one goal done or logged');
    expect(dayRule(true)).toBe(
      '25 minutes, or one goal, problem or lesson done or logged',
    );
  });

  it('H: after a gap the heading says the run ended, once; never "No streak yet"', () => {
    expect(
      runHeadline({
        current: 0,
        broke: { was: 10 },
        lastCounted: '2026-11-24',
      }),
    ).toBe('Your 10 days in a row ended');
    expect(
      runHeadline({ current: 0, broke: null, lastCounted: '2026-11-01' }),
    ).toBe('A new run starts today');
    expect(runHeadline({ current: 0, broke: null, lastCounted: null })).toBe(
      'No streak yet',
    );
    expect(
      runHeadline({ current: 1, broke: { was: 10 }, lastCounted: TODAY }),
    ).toBe('Day 1');
  });

  it('H: a running session is in the open day’s minutes, never "0 of 25 min"', () => {
    const now = at(TODAY, '10:12');
    const base = { todayCounts: false, todayMinutes: 0, runningSince: null };
    expect(openDayLine(base, false, now)).toBe(
      'Today is open: 0 of 25 min, or one goal done or logged.',
    );
    expect(
      openDayLine({ ...base, runningSince: at(TODAY, '10:00') }, true, now),
    ).toBe(
      'Today is open: 12 of 25 min with a session running, or one goal, problem or lesson done or logged.',
    );
    expect(
      openDayLine(
        { ...base, todayMinutes: 15, runningSince: at(TODAY, '10:00') },
        true,
        now,
      ),
    ).toBe('A session is running: today counts once it ends.');
    expect(openDayLine({ ...base, todayCounts: true }, true, now)).toBe(
      'Today counts.',
    );
  });
});

describe('the review’s words (WI-156, UX-11)', () => {
  it('names DSA as Practice and leaves the other kinds as they are', () => {
    expect(kindName('DSA')).toBe('Practice');
    expect(kindName('Technical')).toBe('Technical');
  });
});
