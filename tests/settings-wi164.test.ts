import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
import { isIanaZone, zoneChoices, zoneMatches } from '../src/lib/zones';
import { limitInput } from '../src/features/ai/domain';
import { reminderText, wrapText } from '../src/features/reminders/domain';
import { lastSentText } from '../src/features/settings/domain';

/**
 * WI-164: the Settings review of 2026-12-11, the bugs. The pure rules; the database ones are in
 * `settings-wi164-database.test.ts`.
 */
describe('The timezone list (WI-164, review S)', () => {
  it('offers a city by today’s name, never beside its older spelling', () => {
    const list = zoneChoices();
    expect(list).toContain('Asia/Kolkata');
    expect(list).not.toContain('Asia/Calcutta');
    expect(list).toContain('Europe/Kyiv');
    expect(list).not.toContain('Europe/Kiev');
    // Each one can still be saved, and no zone is listed twice.
    expect(list.filter((z) => !isIanaZone(z))).toEqual([]);
    expect(new Set(list).size).toBe(list.length);
  });

  it('keeps the owner’s stored zone in the list even in its older spelling', () => {
    expect(zoneChoices('Asia/Calcutta')).toContain('Asia/Calcutta');
  });

  it('finds a zone by what a person types', () => {
    expect(zoneMatches('America/New_York', 'new york')).toBe(true);
    expect(zoneMatches('America/New_York', 'NEW-YORK')).toBe(true);
    expect(zoneMatches('Asia/Kolkata', 'kolk')).toBe(true);
    expect(zoneMatches('Asia/Kolkata', 'asia/kol')).toBe(true);
    expect(zoneMatches('Asia/Kolkata', 'toronto')).toBe(false);
    // Nothing typed: everything is listed.
    expect(zoneMatches('Asia/Kolkata', '  ')).toBe(true);
  });
});

describe('The monthly AI limit takes plain amounts only (WI-164, ARCH-19)', () => {
  it('reads "none" and decimals', () => {
    expect(limitInput.parse('none')).toBeNull();
    expect(limitInput.parse('5')).toBe(5_000_000);
    expect(limitInput.parse(' 2.50 ')).toBe(2_500_000);
  });

  it('refuses what only a program would call a number, in the owner’s words', () => {
    for (const bad of ['0x10', '1e2', '-3', '', '5,00', 'ten', '.5', '5.'])
      expect(limitInput.safeParse(bad).error?.issues[0]?.message, bad).toBe(
        'Choose No limit, or an amount from US$0.10 to US$1000.',
      );
  });
});

describe('Reminder words with Practice off (WI-164, ARCH-13)', () => {
  const open = {
    streak: { current: 4, todayCounts: false },
    todayMinutes: 10,
    tomorrowFirst: null,
    week: null,
  };

  it('names a problem only while Practice is on', () => {
    expect(wrapText(open).text).toContain('25 minute ya ek problem kar lo');
    expect(wrapText({ ...open, practice: true }).text).toContain('ek problem');
    const off = wrapText({ ...open, practice: false }).text;
    expect(off).toContain('25 minute ya ek goal kar lo');
    expect(off).not.toContain('problem');
  });

  it('says the same for a streak that has not begun, in the wrap and the plan', () => {
    const none = { ...open, streak: { current: 0, todayCounts: false } };
    expect(wrapText({ ...none, practice: false }).text).toContain(
      '25 minute ya ek goal se streak shuru ho sakta hai',
    );
    const start = new Date('2026-12-11T14:00:00Z');
    const block = {
      id: 'b',
      title: 'Read chapter 3',
      plannedStart: start,
      plannedEnd: new Date(+start + 3_600_000),
      status: 'PLANNED' as const,
      recorded: false,
    };
    const ctx = {
      zone: 'America/Toronto',
      now: new Date('2026-12-11T13:00:00Z'),
      streak: { current: 0, todayCounts: false },
      quote: { text: 'q', by: 'a' },
    };
    const due = { kind: 'plan' as const, first: block, blocks: [block] };
    expect(reminderText(due, ctx).body).toContain('ek problem se aaj shuru');
    const off = reminderText(due, { ...ctx, practice: false }).body;
    expect(off).toContain('25 minute ya ek goal se aaj shuru hoga');
    expect(off).not.toContain('problem');
  });
});

describe('"Last sent" (WI-164, review G)', () => {
  it('reads the latest delivery and says nothing when none was delivered', () => {
    expect(lastSentText([null, null], 'America/Toronto')).toBe('');
    expect(
      lastSentText(
        [new Date('2026-12-10T13:00:00Z'), new Date('2026-12-11T02:00:00Z')],
        'America/Toronto',
      ),
    ).toBe(' · Last sent 10 Dec, 9:00 PM');
  });
});
