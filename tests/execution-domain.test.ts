import { describe, it, expect } from 'vitest';
import {
  interval,
  isFocusCategory,
  overlaps,
  routineOccurrence,
  routineOverlaps,
} from '../src/features/schedule/domain';
import { weekDays, shiftDay } from '../src/lib/day';
import { minutes } from '../src/lib/time';
const zone = 'America/Toronto';
describe('editable schedules', () => {
  it('uses Monday–Sunday across month/year boundaries', () =>
    expect(weekDays('2027-01-01')).toEqual([
      '2026-12-28',
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
      '2027-01-03',
    ]));
  it('moves calendar dates independently from machine timezone', () =>
    expect(shiftDay('2026-03-08', 1)).toBe('2026-03-09'));
  it('rejects reversed and zero duration intervals', () => {
    expect(() =>
      interval('2026-09-23', '09:00', '2026-09-23', '08:00', zone),
    ).toThrow();
    expect(() =>
      interval('2026-09-23', '09:00', '2026-09-23', '09:00', zone),
    ).toThrow();
  });
  it('generates all selected weekdays only', () => {
    const r = {
      weekdays: [1, 3],
      startLocal: '07:30',
      endLocal: '09:00',
      enabled: true,
    };
    expect(routineOccurrence(r, '2026-09-23', zone)).not.toBeNull();
    expect(routineOccurrence(r, '2026-09-24', zone)).toBeNull();
  });
  it('computes elapsed time across both DST changes', () => {
    const r = {
      weekdays: [0],
      startLocal: '01:30',
      endLocal: '03:30',
      enabled: true,
    };
    const spring = routineOccurrence(r, '2026-03-08', zone)!;
    const fall = routineOccurrence(
      { ...r, endLocal: '02:30' },
      '2026-11-01',
      zone,
    )!;
    expect(minutes(spring.plannedStart, spring.plannedEnd)).toBe(60);
    expect(minutes(fall.plannedStart, fall.plannedEnd)).toBe(120);
  });
  it('finds overlaps but permits adjacent blocks', () => {
    expect(
      overlaps(
        { start: new Date(0), end: new Date(60) },
        { start: new Date(30), end: new Date(90) },
      ),
    ).toBe(true);
    expect(
      overlaps(
        { start: new Date(0), end: new Date(60) },
        { start: new Date(60), end: new Date(90) },
      ),
    ).toBe(false);
  });
  it('finds recurring overlaps across Sunday and Monday', () => {
    const a = {
      weekdays: [0],
      startLocal: '23:30',
      endLocal: '01:00',
      enabled: true,
    };
    const b = {
      weekdays: [1],
      startLocal: '00:30',
      endLocal: '02:00',
      enabled: true,
    };
    expect(routineOverlaps(a, b)).toBe(true);
    expect(routineOverlaps(a, { ...b, enabled: false })).toBe(false);
    expect(routineOverlaps(a, { ...b, startLocal: '01:00' })).toBe(false);
  });
  it('finds recurring overlaps across Saturday/Sunday wraparound', () =>
    expect(
      routineOverlaps(
        {
          weekdays: [6],
          startLocal: '23:30',
          endLocal: '01:00',
          enabled: true,
        },
        {
          weekdays: [0],
          startLocal: '00:30',
          endLocal: '01:30',
          enabled: true,
        },
      ),
    ).toBe(true));
});

describe('focus time by kind (WI-153)', () => {
  it('leaves out Work, Gym and Personal however they are written', () => {
    for (const c of ['WORK', 'Work', 'work', ' Gym ', 'PERSONAL', 'Personal'])
      expect(isFocusCategory(c)).toBe(false);
  });
  it('counts every other kind', () => {
    for (const c of ['DSA', 'Study', 'Reading', 'Job search', 'Workout'])
      expect(isFocusCategory(c)).toBe(true);
  });
});
