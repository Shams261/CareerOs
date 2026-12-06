import { describe, expect, it } from 'vitest';
import { isIanaZone, zoneChoices, zoneLabel } from '../src/lib/zones';
import { GENERAL_KINDS, kindSuggestions } from '../src/features/schedule/kinds';

describe('The timezone is an IANA name (WI-153)', () => {
  it('accepts real zones', () => {
    for (const zone of [
      'Asia/Kolkata',
      'America/Toronto',
      'Europe/London',
      'America/Argentina/Buenos_Aires',
      'America/Port-au-Prince',
      'Etc/GMT+5',
      'UTC',
    ])
      expect(isIanaZone(zone), zone).toBe(true);
  });

  it('refuses anything else', () => {
    for (const zone of [
      'Mars/Base',
      '+05:30',
      '-04:00',
      'asia/kolkata',
      'EST',
      '',
      ' Asia/Kolkata',
      'Asia/Kolkata; DROP',
    ])
      expect(isIanaZone(zone), zone).toBe(false);
  });

  it('lists every zone the runtime knows, UTC and the owner’s own', () => {
    const list = zoneChoices('Asia/Kolkata', 'Mars/Base', null);
    expect(list).toContain('America/Toronto');
    expect(list).toContain('UTC');
    expect(list).toContain('Asia/Kolkata');
    expect(list).not.toContain('Mars/Base');
    expect(new Set(list).size).toBe(list.length);
    // Every listed zone can be saved.
    expect(list.filter((z) => !isIanaZone(z))).toEqual([]);
    expect(zoneLabel('America/Port_of_Spain')).toBe('America/Port of Spain');
  });
});

describe('Kind suggestions (WI-153)', () => {
  const all = { practice: true, jobs: true };
  const none = { practice: false, jobs: false };

  it('puts the owner’s own kinds first, then the general ones', () => {
    expect(kindSuggestions(['Maths', 'English'], none)).toEqual([
      'Maths',
      'English',
      ...GENERAL_KINDS,
    ]);
  });

  it('keeps each kind once, however it was written', () => {
    expect(
      kindSuggestions(
        [
          'SYSTEM_DESIGN',
          'System design',
          'system-design',
          'OTHER',
          ' ',
          'DSA',
        ],
        all,
      ),
    ).toEqual([
      'SYSTEM_DESIGN',
      'OTHER',
      'DSA',
      'Study',
      'Work',
      'Exercise',
      'Reading',
      'Personal',
      'Job search',
    ]);
  });

  it('adds DSA only with Practice on and Job search only with Jobs on', () => {
    expect(kindSuggestions([], all)).toEqual([
      ...GENERAL_KINDS,
      'DSA',
      'Job search',
    ]);
    expect(kindSuggestions([], { practice: true, jobs: false })).toEqual([
      ...GENERAL_KINDS,
      'DSA',
    ]);
    expect(kindSuggestions([], { practice: false, jobs: true })).toEqual([
      ...GENERAL_KINDS,
      'Job search',
    ]);
    expect(kindSuggestions([], none)).toEqual([...GENERAL_KINDS]);
    // The owner's own DSA stays theirs while Practice is off.
    expect(kindSuggestions(['DSA'], none)[0]).toBe('DSA');
  });
});
