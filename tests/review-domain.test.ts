import { describe, expect, it } from 'vitest';
import {
  reviewWeekParam,
  reviewInput,
  weekBounds,
  weeklyPromptDue,
} from '../src/features/review/domain';
import { weekOf } from '../src/lib/day';
import { plural } from '../src/lib/copy';
import { localInstant } from '../src/lib/time';

const zone = 'America/Toronto';
const at = (day: string, time: string) => localInstant(day, time, zone);
const H = 3600000;

describe('owner-local weeks', () => {
  it('maps any day to its Monday and rejects non-Monday week starts', () => {
    expect(weekOf('2026-09-27')).toBe('2026-09-21'); // Sunday belongs to the week before
    expect(weekOf('2026-09-21')).toBe('2026-09-21');
    expect(weekOf('2026-09-24')).toBe('2026-09-21');
    expect(() => weekBounds('2026-09-22', zone)).toThrow('Monday');
    expect(reviewInput.safeParse({ weekStart: '2026-09-23' }).success).toBe(
      false,
    );
  });
  it('uses local midnights, giving 167h and 169h weeks across Toronto DST', () => {
    const normal = weekBounds('2026-09-21', zone);
    expect(normal.start.toISOString()).toBe('2026-09-21T04:00:00.000Z');
    expect(+normal.end - +normal.start).toBe(168 * H);
    const spring = weekBounds('2026-03-02', zone); // Sunday 8 March springs forward
    expect(+spring.end - +spring.start).toBe(167 * H);
    const fall = weekBounds('2026-10-26', zone); // Sunday 1 November falls back
    expect(+fall.end - +fall.start).toBe(169 * H);
    expect(fall.days).toEqual([
      '2026-10-26',
      '2026-10-27',
      '2026-10-28',
      '2026-10-29',
      '2026-10-30',
      '2026-10-31',
      '2026-11-01',
    ]);
  });
});

describe('next week and prompts', () => {
  it('prompts only on Sunday while the review is open', () => {
    const sunday = at('2026-09-27', '19:00'),
      saturday = at('2026-09-26', '19:00');
    expect(weeklyPromptDue(sunday, zone, null)).toBe(true);
    expect(weeklyPromptDue(sunday, zone, { completedAt: sunday })).toBe(false);
    expect(weeklyPromptDue(saturday, zone, null)).toBe(false);
  });
});

describe('the week parameter (WI-097)', () => {
  it('snaps a real day to its Monday and falls back on a date that does not exist', () => {
    expect(reviewWeekParam('2026-11-04', '2026-10-26')).toBe('2026-11-02');
    expect(reviewWeekParam('2026-11-02', '2026-10-26')).toBe('2026-11-02');
    expect(reviewWeekParam(undefined, '2026-10-26')).toBe('2026-10-26');
    for (const bad of [
      'abc',
      '2026-13-99',
      '9999-99-99',
      '0000-00-00',
      '2026-02-30',
      '2026-11-4',
    ])
      expect(reviewWeekParam(bad, '2026-10-26')).toBe('2026-10-26');
  });
  it('says one and many', () => {
    expect(plural(1, 'application')).toBe('1 application');
    expect(plural(2, 'priority', 'priorities')).toBe('2 priorities');
  });
});
