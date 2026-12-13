import { describe, expect, it } from 'vitest';
import {
  countedOn,
  pathDays,
  pathDayWords,
  walkedTo,
  walkerAt,
} from '@/features/week/path-domain';

const week = [
  '2026-12-07',
  '2026-12-08',
  '2026-12-09',
  '2026-12-10',
  '2026-12-11',
  '2026-12-12',
  '2026-12-13',
];

describe('the week path (WI-170)', () => {
  it('reads each day from the streak: counted, bridged, quiet, today, ahead', () => {
    const p = pathDays(
      week,
      '2026-12-10',
      ['2026-12-07', '2026-12-09'],
      ['2026-12-08'],
    );
    expect(p.map((d) => d.state)).toEqual([
      'counted',
      'bridged',
      'counted',
      'today',
      'ahead',
      'ahead',
      'ahead',
    ]);
  });
  it('says a day that did not count plainly, never as missed', () => {
    const [d] = pathDays(week, '2026-12-10', ['2026-12-01'], []);
    expect(d.state).toBe('quiet');
    expect(pathDayWords(d)).toMatch(/^Mon 7 Dec.*did not count$/);
  });
  it('a day before the first counted one is no gap, as the header reads it', () => {
    const p = pathDays(week, '2026-12-10', ['2026-12-09'], []);
    expect(p.slice(0, 3).map((d) => d.state)).toEqual([
      'before',
      'before',
      'counted',
    ]);
  });
  it('counts only counted days (a bridge keeps a day, Progress does not count it)', () => {
    const p = pathDays(week, '2026-12-10', ['2026-12-07'], ['2026-12-08']);
    expect(countedOn(p)).toBe(1);
  });
  it('walks to today this week, to the last kept day of a week gone', () => {
    const p = pathDays(week, '2026-12-20', ['2026-12-07', '2026-12-09'], []);
    expect(walkedTo(p, 6, true)).toBe(2);
    expect(
      walkedTo(pathDays(week, '2026-12-20', ['2026-12-01'], []), 6, true),
    ).toBe(0);
    expect(walkedTo(p, 3, false)).toBe(3);
  });
  it('a today that counts is counted', () => {
    expect(pathDays(week, '2026-12-10', ['2026-12-10'], [])[3].state).toBe(
      'counted',
    );
  });
  it('puts the walker on today, on Sunday once the week is over, nowhere before it', () => {
    expect(walkerAt(week, '2026-12-10')).toBe(3);
    expect(walkerAt(week, '2026-12-20')).toBe(6);
    expect(walkerAt(week, '2026-12-01')).toBe(-1);
  });
});
