import { describe, expect, it } from 'vitest';
import { shiftDay } from '@/lib/day';
import {
  counts,
  streakFacts,
  streakState,
  type DayFact,
} from '@/features/streak/domain';

const TODAY = '2026-12-10'; // a Thursday
const work: DayFact = { minutes: 30, logged: 0 };
/** Facts for days counted back from today: 1 is yesterday. */
const days = (...back: number[]) =>
  new Map(back.map((n) => [shiftDay(TODAY, -n), work]));
const state = (
  facts: Map<string, DayFact>,
  repairs: string[] = [],
  today = TODAY,
) => streakState({ facts, repairs: new Set(repairs), today });

describe('the streak (WI-150, ADR-035)', () => {
  it('counts a day with 25 minutes or one thing logged, on any weekday', () => {
    expect(counts({ minutes: 25, logged: 0 })).toBe(true);
    expect(counts({ minutes: 0, logged: 1 })).toBe(true);
    expect(counts({ minutes: 24, logged: 0 })).toBe(false);
    expect(counts(undefined)).toBe(false);
    // Saturday and Sunday count like any day: 5, 6 Dec are the weekend.
    const s = state(days(1, 2, 3, 4, 5, 6));
    expect(s.current).toBe(6);
  });

  it('keeps the run while today is still open, and adds today once it counts', () => {
    const open = state(days(1, 2, 3));
    expect(open).toMatchObject({ current: 3, todayCounts: false, broke: null });
    const done = state(days(0, 1, 2, 3));
    expect(done).toMatchObject({ current: 4, todayCounts: true });
  });

  it('names the last day that counted, which the Restart offer is about (WI-152)', () => {
    // Away for nine days: the offer is for this gap, and stays answered until a day counts.
    const away = state(days(9, 10));
    expect(away).toMatchObject({
      idleDays: 9,
      lastCounted: shiftDay(TODAY, -9),
    });
    expect(state(days(0, 9)).lastCounted).toBe(TODAY);
    expect(state(new Map()).lastCounted).toBeNull();
  });

  it('ends the run on a day without work, and says so only the day after', () => {
    // Worked 4 days, nothing yesterday.
    const s = state(days(2, 3, 4, 5));
    expect(s.current).toBe(0);
    expect(s.broke).toEqual({ day: shiftDay(TODAY, -1), was: 4 });
    // It can be asked for at once (WI-184); it holds when today counts.
    expect(s).toMatchObject({ canBridge: true, asked: false, pointsAtGap: 1 });
    // Two empty days: nothing to bring back.
    expect(state(days(3, 4, 5)).broke).toBeNull();
  });

  it('holds a run asked back until today counts, and leaves it ended when today never does (WI-184)', () => {
    const yesterday = shiftDay(TODAY, -1);
    // Asked this morning, nothing done yet: held, the point still saved, the dot not bridged.
    const held = state(days(2, 3, 4, 5), [yesterday]);
    expect(held).toMatchObject({
      current: 0,
      asked: true,
      canBridge: false,
      points: 1,
      bridgedYesterday: false,
      broke: { day: yesterday, was: 4 },
    });
    expect(held.week.find((d) => d.day === yesterday)?.dot).toBe('none');
    expect(held.bridged).toEqual([]);
    // Today counts: it holds, and the point is spent.
    expect(state(days(0, 2, 3, 4, 5), [yesterday])).toMatchObject({
      current: 5,
      asked: false,
      points: 0,
      bridgedYesterday: true,
      broke: null,
    });
    // Today never counted: seen from tomorrow the run ended, and the point was never spent.
    const tomorrow = shiftDay(TODAY, 1);
    const lost = state(days(2, 3, 4, 5), [yesterday], tomorrow);
    expect(lost).toMatchObject({ current: 0, points: 1, broke: null });
    expect(lost.bridged).toEqual([]);
    expect(lost.runs.at(-1)).toBe(4);
  });

  it('brings a run back with a point once today counts, and the point is spent', () => {
    const facts = days(0, 2, 3, 4, 5);
    const before = state(facts);
    expect(before).toMatchObject({ current: 1, canBridge: true, points: 1 });
    const after = state(facts, [shiftDay(TODAY, -1)]);
    expect(after).toMatchObject({ current: 5, broke: null, points: 0 });
    // With no point saved the next gap cannot be bridged.
    const later = shiftDay(TODAY, 2);
    const again = state(
      new Map([...facts, [later, work]]),
      [shiftDay(TODAY, -1)],
      later,
    );
    expect(again.broke).toEqual({ day: shiftDay(TODAY, 1), was: 5 });
    expect(again.canBridge).toBe(false);
  });

  it('saves one more point every seven counted days, two at most', () => {
    const run = (n: number) =>
      state(days(...Array.from({ length: n }, (_, i) => i)));
    expect(run(6).points).toBe(1);
    expect(run(7).points).toBe(2);
    expect(run(30).points).toBe(2);
    expect(run(30).best).toBe(30);
  });

  it('a bridge on a day that had no run before it changes nothing', () => {
    const s = state(days(0), [shiftDay(TODAY, -1)]);
    expect(s).toMatchObject({ current: 1, points: 1 });
  });

  it('says the streak and the week as one line of facts', () => {
    // WI-157 (ADR-039): the week is told in days counted by the streak's rule, never sessions.
    expect(
      streakFacts(
        state(new Map([...days(1, 2), [TODAY, { minutes: 12, logged: 0 }]])),
      ),
    ).toBe(
      'Day 2, today still open (12 of 25 min). 2 of 7 days counted this week. 1 of 2 points saved.',
    );
    expect(streakFacts(state(days(2, 3)))).toMatch(
      /^The run of 2 ended yesterday, today still open/,
    );
    expect(streakFacts(state(days(0)))).toMatch(/^Day 1, today counts\./);
    expect(streakFacts(state(days(0)))).not.toMatch(/session/);
  });

  it('shows the week as seven dots from Monday', () => {
    const s = state(days(0, 1, 3), [shiftDay(TODAY, -2)]);
    expect(s.week.map((d) => d.dot)).toEqual([
      'counted', // Mon 7
      'bridged', // Tue 8
      'counted', // Wed 9
      'counted', // Thu 10, today
      'ahead',
      'ahead',
      'ahead',
    ]);
    expect(state(days(1)).week[3].dot).toBe('open');
    // Days before the first counted one are not marked as empty.
    expect(
      state(days(0))
        .week.map((d) => d.dot)
        .slice(0, 4),
    ).toEqual(['ahead', 'ahead', 'ahead', 'counted']);
    expect(state(new Map()).week[3].dot).toBe('open');
  });
});
