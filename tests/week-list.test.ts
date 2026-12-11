import { describe, expect, it } from 'vitest';
import { dayName, weekRange } from '@/features/schedule/week-list';

describe('weekGroups (WI-083)', () => {
  it('names days and weeks', () => {
    expect(dayName('2026-11-01')).toBe('Sun 1');
    expect(
      weekRange([
        '2026-10-26',
        '2026-10-27',
        '2026-10-28',
        '2026-10-29',
        '2026-10-30',
        '2026-10-31',
        '2026-11-01',
      ]),
    ).toBe('26 Oct – 1 Nov');
    expect(
      weekRange([
        '2026-10-19',
        '2026-10-20',
        '2026-10-21',
        '2026-10-22',
        '2026-10-23',
        '2026-10-24',
        '2026-10-25',
      ]),
    ).toBe('19 – 25 Oct');
  });
});
