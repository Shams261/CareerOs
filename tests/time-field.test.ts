import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TIME_PATTERN, tidyTime, typedTime } from '@/lib/time-input';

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
  it('the field posts HH:MM through the pattern and says how to type it', () => {
    const field = readFileSync(
      join(process.cwd(), 'src/components/time-field.tsx'),
      'utf8',
    );
    expect(field).toMatch(/pattern=\{TIME_PATTERN\}/);
    expect(field).toMatch(/inputMode="numeric"/);
    expect(field).toMatch(/title="24-hour time, such as 14:30"/);
    expect(field).not.toMatch(/from 'zod'/);
  });
});
