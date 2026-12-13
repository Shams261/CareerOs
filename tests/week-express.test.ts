import { describe, expect, it } from 'vitest';
import {
  ease,
  hourIn,
  stationX,
  stopLeft,
  stopLook,
  timeOfDay,
  trainStart,
  trainX,
  travelMs,
  weekDates,
  windowXs,
} from '../src/features/week/express-domain';

describe('the Weekly Express (WI-170)', () => {
  it('follows the owner’s clock: night, the low sun, day', () => {
    expect([0, 5, 20, 23].map(timeOfDay)).toEqual([
      'night',
      'night',
      'night',
      'night',
    ]);
    expect([6, 7, 17, 19].map(timeOfDay)).toEqual([
      'sunset',
      'sunset',
      'sunset',
      'sunset',
    ]);
    expect([8, 12, 16].map(timeOfDay)).toEqual(['day', 'day', 'day']);
  });

  it('reads the hour in the owner’s zone, across daylight saving', () => {
    // 2026-12-13 04:30 UTC is 23:30 the evening before in Toronto (EST, UTC-5).
    expect(hourIn('America/Toronto', new Date('2026-12-13T04:30:00Z'))).toBe(
      23,
    );
    // 2026-07-01 16:00 UTC is noon in Toronto (EDT, UTC-4).
    expect(hourIn('America/Toronto', new Date('2026-07-01T16:00:00Z'))).toBe(
      12,
    );
    expect(hourIn('Asia/Kolkata', new Date('2026-12-13T00:00:00Z'))).toBe(5);
  });

  it('spaces seven stations over the wide picture and over a phone’s stretch', () => {
    expect(Array.from({ length: 7 }, (_, i) => stationX(i, false))).toEqual([
      88, 227, 366, 505, 644, 783, 922,
    ]);
    const phone = Array.from({ length: 7 }, (_, i) => stationX(i, true));
    expect(phone[0]).toBeGreaterThan(400);
    expect(phone[6]).toBeLessThan(1200);
    // A plate's % across the picture is its station's place in the box shown.
    expect(stopLeft(0, false)).toBeCloseTo(88 / 12);
    expect(stopLeft(3, true)).toBe(50);
  });

  it('stops the train at its station and never off the picture', () => {
    expect(trainX(5, false)).toBe(783);
    expect(trainX(0, false)).toBe(109);
    expect(trainX(0, true)).toBe(503);
    expect(trainStart(false)).toBeLessThan(trainX(0, false));
    expect(trainStart(true)).toBeLessThan(trainX(0, true));
  });

  it('runs a short hop quickly and the whole line in at most 3.2 seconds', () => {
    expect(travelMs(500, 500)).toBe(540);
    expect(travelMs(-90, 922)).toBeCloseTo(2918.2);
    expect(travelMs(-2000, 2000)).toBe(3200);
    expect([0, 0.5, 1].map(ease)).toEqual([0, 0.5, 1]);
  });

  it('lights one window a goal, centred on the door, seven at most', () => {
    expect(windowXs(0)).toEqual([]);
    expect(windowXs(1)).toEqual([0]);
    expect(windowXs(6)).toEqual([-60, -36, -12, 12, 36, 60]);
    expect(windowXs(7)).toEqual([-63, -42, -21, 0, 21, 42, 63]);
    expect(windowXs(12)).toHaveLength(7);
  });

  it('draws a plate by the streak’s word for the day', () => {
    expect(stopLook('counted')).toBe('counted');
    expect(stopLook('bridged')).toBe('kept');
    expect(stopLook('ahead')).toBe('ahead');
    expect(
      ['quiet', 'before', 'today'].map((s) => stopLook(s as 'quiet')),
    ).toEqual(['open', 'open', 'open']);
  });

  it('names a week by its dates, the month and year once when they do not change', () => {
    expect(weekDates('2026-12-07', '2026-12-13')).toBe('7 – 13 Dec 2026');
    expect(weekDates('2026-11-30', '2026-12-06')).toBe('30 Nov – 6 Dec 2026');
    expect(weekDates('2026-12-28', '2027-01-03')).toBe(
      '28 Dec 2026 – 3 Jan 2027',
    );
  });
});
