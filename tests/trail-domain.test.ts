import { describe, expect, it } from 'vitest';
import {
  CABLE_VIEW,
  blockDone,
  TRAIL_STOPS,
  cableCarX,
  cablePlate,
  cableStopX,
  nextStop,
  nextStopLine,
  stopWords,
  trailLegs,
  trailLine,
  trailStops,
} from '../src/features/today/trail-domain';

const at = (h: number) =>
  new Date(`2026-12-12T${String(h).padStart(2, '0')}:00:00Z`);
const block = (
  id: string,
  h: number,
  status = 'PLANNED',
  weekGoalId: string | null = null,
) => ({
  id,
  title: `Goal ${id}`,
  at: `${String(h).padStart(2, '0')}:00`,
  start: at(h),
  status,
  weekGoalId,
});

/** WI-170 (ADR-045): Home's goals of the day as the stops of a trail. */
describe('the day trail', () => {
  it('puts the timed goals in time order, then the ones without a time, and leaves out cancelled ones', () => {
    const t = trailStops({
      blocks: [
        block('b', 14),
        block('a', 9, 'COMPLETED'),
        block('c', 11, 'CANCELLED'),
      ],
      untimed: [{ id: 'g', title: 'Read', done: false }],
      unfinished: new Set(),
    });
    expect(t.stops.map((s) => s.key)).toEqual(['block:a', 'block:b', 'goal:g']);
    expect(t.stops.map((s) => s.anchor)).toEqual([
      'block-a',
      'block-b',
      'goal-g',
    ]);
    expect(t.stops[2].at).toBeNull();
    expect([t.done, t.total]).toEqual([1, 3]);
  });
  it('does not count a done time of a goal still being counted in units', () => {
    const t = trailStops({
      blocks: [block('a', 9, 'COMPLETED', 'w1')],
      untimed: [],
      unfinished: new Set(['w1']),
    });
    expect(t.stops[0].done).toBe(false);
  });
  it('draws seven stops at most and names the rest', () => {
    const t = trailStops({
      blocks: Array.from({ length: 9 }, (_, i) => block(`b${i}`, 6 + i)),
      untimed: [],
      unfinished: new Set(),
    });
    expect(t.stops).toHaveLength(TRAIL_STOPS);
    expect(t.more).toBe(2);
    expect(t.total).toBe(9);
  });
  it('walks one leg for every reached stop, in any order', () => {
    const t = trailStops({
      blocks: [block('a', 9), block('b', 10), block('c', 11, 'COMPLETED')],
      untimed: [],
      unfinished: new Set(),
    });
    expect(trailLegs(t)).toBe(1);
  });
  it('says where the day stands in words', () => {
    expect(trailLine({ done: 2, total: 5 })).toBe('2 of 5 goals');
    expect(trailLine({ done: 5, total: 5 })).toBe('All 5 goals done');
    expect(trailLine({ done: 1, total: 1 })).toBe('Your goal is done');
    expect(trailLine({ done: 0, total: 0 })).toMatch(/Add a goal/);
    const stop = {
      key: 'k',
      title: 'Two Sum',
      at: '07:30',
      done: true,
      anchor: 'a',
    };
    expect(stopWords(stop, 2)).toBe('stop 2, done');
    expect(stopWords({ ...stop, at: null, done: false }, 3)).toBe(
      'stop 3, not done yet, any time today',
    );
  });
});

/** WI-170 (2026-12-13): the trail drawn as a cable line in the Weekly Express's valley. */
describe('the cable line', () => {
  const stops = (done: boolean[]) =>
    done.map((d, i) => ({
      key: `goal:${i}`,
      title: `Goal ${i}`,
      at: null,
      done: d,
      anchor: `goal-${i}`,
    }));
  const line = (done: boolean[]) => {
    const s = stops(done);
    return { stops: s, done: done.filter(Boolean).length, total: s.length };
  };

  it('spreads the stops evenly between the towers', () => {
    expect(cableStopX(0, 1)).toBe(600);
    expect([0, 1, 2].map((i) => cableStopX(i, 3))).toEqual([400, 600, 800]);
    const seven = Array.from({ length: 7 }, (_, i) => cableStopX(i, 7));
    expect(seven[0]).toBeGreaterThan(170);
    expect(seven[6]).toBeLessThan(978);
  });

  it('keeps the car by the first tower until a goal is done, then at the last stop reached', () => {
    expect(cableCarX(line([false, false, false]))).toBe(252);
    expect(cableCarX(line([true, false, false]))).toBe(400);
    // Finishing the evening's goal first still moves the car one stop, in the line's order.
    expect(cableCarX(line([false, false, true]))).toBe(400);
    expect(cableCarX(line([true, true, false]))).toBe(600);
  });

  it('brings the car to the TODAY station once every goal is done', () => {
    expect(cableCarX(line([true, true, true]))).toBe(1035);
    expect(cableCarX(line([]))).toBe(252);
  });

  it('sets a stop’s plate under its place on the cable, on the meadow', () => {
    const p = cablePlate(1, 3);
    expect(p.left).toBe(50);
    expect(p.top).toBeCloseTo(((404 - CABLE_VIEW.y) / CABLE_VIEW.h) * 100);
    expect(p.top).toBeLessThan(100);
  });
});

/** WI-170 (2026-12-13): the Daily Express names the next stop by its goal, never "2 of 3". */
describe('the next stop', () => {
  const stop = (title: string, at: string | null, done: boolean) => ({
    key: title,
    title,
    at,
    done,
    anchor: title,
  });
  it('names the first goal not done yet, with its time', () => {
    const t = {
      stops: [
        stop('Read', '14:00', true),
        stop('Two Pointers', '16:00', false),
      ],
      done: 1,
      total: 2,
    };
    expect(nextStop(t)?.title).toBe('Two Pointers');
    expect(nextStopLine(t)).toBe('Next stop: 16:00 · Two Pointers');
  });
  it('leaves the time out for a goal of the day without one', () => {
    const t = { stops: [stop('Stretch', null, false)], done: 0, total: 1 };
    expect(nextStopLine(t)).toBe('Next stop: Stretch');
    // A goal whose session is running is "On now", even when an earlier one is still open
    // (WI-182).
    expect(
      nextStopLine({
        stops: [
          stop('Read', '14:00', false),
          { ...stop('Two Pointers', '17:40', false), on: true },
        ],
        done: 0,
        total: 2,
      }),
    ).toBe('On now: 17:40 · Two Pointers');
    // A stop whose time has passed is still open, never what comes next.
    const late = { ...stop('Read', '16:00', false), late: true };
    expect(
      nextStopLine({
        stops: [late, stop('Mock', '20:00', false)],
        done: 0,
        total: 2,
      }),
    ).toBe('Next stop: 20:00 · Mock');
    expect(nextStopLine({ stops: [late], done: 0, total: 1 })).toBe(
      'Still open: 16:00 · Read',
    );
  });
  it('says every stop is reached, or what is left beyond the drawn ones', () => {
    expect(
      nextStopLine({ stops: [stop('Read', '14:00', true)], done: 1, total: 1 }),
    ).toBe('Every stop reached today');
    expect(
      nextStopLine({ stops: [stop('Read', '14:00', true)], done: 1, total: 3 }),
    ).toBe('2 more on the list');
    expect(nextStopLine({ stops: [], done: 0, total: 0 })).toMatch(
      /Add a goal/,
    );
  });
});

/** WI-171: Home's count and its trail say "done" by one rule. */
describe('a goal with a time is done', () => {
  const none = new Set<string>();
  it('when its block is completed', () => {
    expect(blockDone({ status: 'COMPLETED', weekGoalId: null }, none)).toBe(
      true,
    );
    expect(blockDone({ status: 'PLANNED', weekGoalId: null }, none)).toBe(
      false,
    );
  });
  it('never when it was let go, so a goal still to finish takes nothing from the count', () => {
    const unfinished = new Set(['g1']);
    // The old count subtracted g1 from the completed blocks even when its block was let go.
    const blocks = [
      { status: 'COMPLETED', weekGoalId: 'g2' },
      { status: 'SKIPPED', weekGoalId: 'g1' },
    ];
    expect(blocks.filter((b) => blockDone(b, unfinished))).toHaveLength(1);
  });
  it('not while it is a goal counted in units still to finish today', () => {
    expect(
      blockDone({ status: 'COMPLETED', weekGoalId: 'g1' }, new Set(['g1'])),
    ).toBe(false);
  });
});
