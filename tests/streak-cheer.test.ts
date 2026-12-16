import { describe, expect, it } from 'vitest';
import { cheerLine } from '../src/features/streak/cheer';

describe('the streak’s line when today counts (WI-183)', () => {
  it('says the run, with fixed words for the first days, the weeks and the longest run', () => {
    expect(cheerLine(1, 9)).toBe('Day 1. The chain starts today.');
    expect(cheerLine(2, 9)).toBe(
      '2 days in a row. Come back tomorrow for three.',
    );
    expect(cheerLine(3, 9)).toBe('3 days in a row. Keep the chain going.');
    expect(cheerLine(7, 9)).toBe('A full week in a row. Keep the chain going.');
    expect(cheerLine(14, 14)).toBe('2 weeks in a row. Keep the chain going.');
    expect(cheerLine(10, 10)).toBe(
      '10 days in a row. None of your runs has been longer.',
    );
    expect(cheerLine(5, 9)).toBe('5 days in a row. Keep the chain going.');
  });
});
