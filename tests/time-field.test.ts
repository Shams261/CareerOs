import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  TIME_PATTERN,
  clockOf,
  tidyTime,
  to24,
  typedTime,
} from '@/lib/time-input';
import { localTime } from '@/lib/validation';

/**
 * One 24-hour time field (WI-166). A browser's own time picker follows the device's locale
 * and shows "02:30 PM", so every time is a text field that takes "HH:MM".
 */
describe('tidyTime', () => {
  it.each([
    ['930', '09:30'],
    ['9', '09:00'],
    ['9:5', '09:05'],
    ['2359', '23:59'],
    ['0000', '00:00'],
    ['14', '14:00'],
    ['14:', '14:00'],
    ['14:3', '14:03'],
    ['14:30', '14:30'],
    ['7.15', '07:15'],
    [' 8:45 ', '08:45'],
  ])('%j becomes %j', (typed, tidy) => {
    expect(tidyTime(typed)).toBe(tidy);
  });
  it.each(['24:00', '12:60', '', 'ab', '2400', '99', '1:2:3', '12345'])(
    '%j is left as typed',
    (typed) => {
      expect(tidyTime(typed)).toBe(typed);
    },
  );
  it('everything it returns tidied is what the pattern accepts', () => {
    const pattern = new RegExp(`^(?:${TIME_PATTERN})$`);
    for (const typed of ['930', '9', '9:5', '2359', '0', '23', '23:5']) {
      expect(tidyTime(typed)).toMatch(pattern);
    }
    for (const bad of ['24:00', '12:60', 'ab', '9:5'])
      expect(bad).not.toMatch(pattern);
  });
});

describe('typedTime', () => {
  it.each([
    ['14', '14:'],
    ['143', '14:3'],
    ['1430', '14:30'],
    ['09', '09:'],
    ['1', '1'],
    ['93', '93'],
    ['930', '930'],
    ['14:', '14:'],
    ['ab', 'ab'],
  ])('%j becomes %j while typing', (typed, shown) => {
    expect(typedTime(typed)).toBe(shown);
  });
});

describe('no browser time picker anywhere', () => {
  const walk = (dir: string, out: string[] = []): string[] => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (name === 'generated') continue;
      if (statSync(p).isDirectory()) walk(p, out);
      else if (/\.tsx?$/.test(name)) out.push(p);
    }
    return out;
  };
  it('every time is the one TimeField', () => {
    const found = walk(join(process.cwd(), 'src')).filter((f) =>
      /type=["']time["']|type: ["']time["']/.test(readFileSync(f, 'utf8')),
    );
    expect(found).toEqual([]);
  });
  it('the field is 12-hour since WI-178, reads what is typed and says how to type it', () => {
    const field = readFileSync(
      join(process.cwd(), 'src/components/time-field.tsx'),
      'utf8',
    );
    expect(field).toMatch(/placeholder="9:30 AM"/);
    expect(field).toMatch(/title="A time such as 9:30 AM"/);
    expect(field).toMatch(/to24\(/);
    expect(field).not.toMatch(/from 'zod'/);
    // The caller's ref still reaches the input (Log time's length chips hold one; WI-178's review).
    expect(field).toMatch(/ref: outer/);
    expect(field).toMatch(/ref=\{both\}/);
  });
  it('Log time’s length chips and Rumi’s card read the shown time as HH:MM (WI-178)', () => {
    const read = (f: string) => readFileSync(join(process.cwd(), f), 'utf8');
    const fields = read('src/features/schedule/quick-fields.tsx');
    expect(fields).toMatch(/const from = to24\(start\.current\.value\)/);
    expect(fields).toMatch(/clockOf\(toClock\(/);
    const card = read('src/features/agent/cards.tsx');
    expect(card).toMatch(/start: to24\(String\(f\.get\('start'\)\)\)/);
    expect(card).toMatch(/end: to24\(String\(f\.get\('end'\)\)\)/);
  });
});

describe('12-hour times (WI-178, the owner’s ask of 2026-12-14)', () => {
  it('reads a typed time as HH:MM, 12-hour or 24-hour', () => {
    for (const [typed, read] of [
      ['9:30 AM', '09:30'],
      ['9:30 am', '09:30'],
      ['9:30pm', '21:30'],
      ['930p', '21:30'],
      ['9 pm', '21:00'],
      ['12:00 AM', '00:00'],
      ['12:15 PM', '12:15'],
      ['21:30', '21:30'],
      ['9', '09:00'],
      ['0930', '09:30'],
    ] as const)
      expect(to24(typed), typed).toBe(read);
    for (const bad of ['13 pm', '0 am', '9:61 am', 'soon', ''])
      expect(to24(bad), bad).toBeNull();
  });
  it('shows HH:MM as a 12-hour time, and anything else as it is', () => {
    expect(clockOf('00:05')).toBe('12:05 AM');
    expect(clockOf('09:00')).toBe('9:00 AM');
    expect(clockOf('12:30')).toBe('12:30 PM');
    expect(clockOf('21:45')).toBe('9:45 PM');
    expect(clockOf('9:3')).toBe('9:3');
  });
  it('lets a form send a 12-hour time where it used to need HH:MM', () => {
    expect(localTime.parse('9:30 PM')).toBe('21:30');
    expect(localTime.parse('07:15')).toBe('07:15');
    expect(() => localTime.parse('soon')).toThrow();
  });
});
