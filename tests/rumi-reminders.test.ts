import { describe, expect, it } from 'vitest';
import {
  remindersDue,
  reminderText,
  wrapText,
  type ReminderBlock,
} from '@/features/reminders/domain';
import { pushPayload, rumiPushText } from '@/features/push/domain';
import { eventBody, eventPatch } from '@/features/calendar/domain';

// 09:00 and 14:00 in Toronto on 3 December 2026 (UTC-5).
const t = (hhmm: string) => new Date(`2026-12-03T${hhmm}:00-05:00`);
const block = (
  id: string,
  start: string,
  end: string,
  over: Partial<ReminderBlock> = {},
): ReminderBlock => ({
  id,
  title: id === 'a' ? 'DSA practice' : 'System design',
  status: 'PLANNED',
  plannedStart: t(start),
  plannedEnd: t(end),
  recorded: false,
  ...over,
});
const day = [block('a', '09:00', '10:30'), block('b', '14:00', '15:00')];
const due = (now: string, blocks = day, running = false, off = false) =>
  remindersDue({ blocks, now: t(now), running, off }).map((d) =>
    d.kind === 'plan' ? 'plan' : `${d.kind}:${d.block.id}`,
  );
const ctx = {
  zone: 'America/Toronto',
  streak: { current: 6, todayCounts: false },
  quote: { text: 'Well begun is half done.', by: 'Aristotle' },
};

describe('Rumi’s reminders (WI-150): told before, called out after', () => {
  it('tells the whole day an hour before the first block', () => {
    expect(due('07:59')).toEqual([]);
    expect(due('08:00')).toEqual(['plan']);
    // From 08:30 the block's own reminder joins it; each is queued once by its key.
    expect(due('08:30')).toEqual(['plan', 'soon:a']);
    expect(due('09:00')).toEqual([]);
  });

  it('reminds thirty minutes before each block', () => {
    expect(due('13:29')).toEqual([]);
    expect(due('13:30')).toEqual(['soon:b']);
    expect(due('13:59')).toEqual(['soon:b']);
  });

  it('calls out a start that passed ten minutes ago with nothing begun', () => {
    expect(due('09:09')).toEqual([]);
    expect(due('09:10')).toEqual(['late:a']);
    // Not after an hour, and not once the block is over.
    expect(due('10:00')).toEqual([]);
    expect(due('14:10', [block('b', '14:00', '14:15')])).toEqual(['late:b']);
    expect(due('14:15', [block('b', '14:00', '14:15')])).toEqual([]);
  });

  it('says nothing about a block that was started, done, skipped or cancelled', () => {
    expect(
      due('09:10', [block('a', '09:00', '10:30', { recorded: true })]),
    ).toEqual([]);
    for (const status of ['COMPLETED', 'SKIPPED', 'CANCELLED', 'IN_PROGRESS'])
      expect(due('09:10', [block('a', '09:00', '10:30', { status })])).toEqual(
        [],
      );
    // A cancelled first block is not the day's first block.
    expect(
      due('13:00', [
        block('a', '09:00', '10:30', { status: 'CANCELLED' }),
        day[1],
      ]),
    ).toEqual(['plan']);
  });

  it('never calls out while a session runs, and is silent on a rest or closed day', () => {
    expect(due('09:10', day, true)).toEqual([]);
    expect(due('13:30', day, true)).toEqual(['soon:b']);
    expect(due('08:30', day, false, true)).toEqual([]);
  });

  it('writes the plan with every block for the inbox, and no title for the lock screen', () => {
    const [plan] = remindersDue({
      blocks: day,
      now: t('08:00'),
      running: false,
      off: false,
    });
    const text = reminderText(plan, { ...ctx, now: t('08:00') });
    expect(text.title).toBe('Aaj ka plan');
    expect(text.body).toContain('09:00 DSA practice · 14:00 System design');
    expect(text.body).toContain('Streak: Day 6. Aaj ka din abhi khula hai.');
    expect(text.body).toContain('“Well begun is half done.” — Aristotle');
    expect(text.push).toContain('Aaj 2 blocks hain, pehla 09:00 par.');
    expect(text.push).not.toMatch(/DSA practice|System design/);
  });

  it('writes the coming block and the passed start the same way', () => {
    const soon = reminderText(
      { kind: 'soon', block: day[1] },
      { ...ctx, now: t('13:35') },
    );
    expect(soon.title).toBe('25 minute mein: System design');
    expect(soon.push).toMatch(/^14:00 ka block 25 minute mein shuru hoga\./);
    const late = reminderText(
      { kind: 'late', block: day[0] },
      { ...ctx, now: t('09:12'), streak: { current: 0, todayCounts: false } },
    );
    expect(late.body).toContain(
      'DSA practice 09:00 par shuru hona tha. 12 minute nikal gaye',
    );
    expect(late.push).toMatch(
      /^09:00 ka block shuru nahi hua\. 12 minute nikal gaye\./,
    );
    expect(late.push).toContain('Streak abhi shuru nahi hua');
    for (const x of [soon, late])
      expect(x.push).not.toMatch(/DSA practice|System design/);
  });

  it('wraps the evening: the day that counts, the day still open, tomorrow, and the week on Sunday', () => {
    const done = wrapText({
      streak: { current: 6, todayCounts: true },
      todayMinutes: 50,
      tomorrowFirst: '09:00',
      week: null,
    });
    expect(done.title).toBe('Aaj ka saar');
    expect(done.text).toBe(
      'Aaj ka din gin liya gaya: 50 minute record hue. Streak: Day 6. Kal pehla block 09:00 par hai.',
    );
    const open = wrapText({
      streak: { current: 6, todayCounts: false },
      todayMinutes: 12,
      tomorrowFirst: null,
      week: { done: 3, target: 5, solved: 2 },
    });
    expect(open.title).toBe('Aaj abhi khula hai');
    expect(open.text).toContain('12 of 25 minute');
    expect(open.text).toContain('warna Day 6 yahin rukega');
    expect(open.text).toContain('Kal ke liye koi block nahi hai');
    expect(open.text).toContain(
      'Is hafte: 3 of 5 sessions, 2 problems apne dum par. Vaade se 2 kam.',
    );
    expect(
      wrapText({
        streak: { current: 1, todayCounts: true },
        todayMinutes: 30,
        tomorrowFirst: '08:00',
        week: { done: 5, target: 5, solved: 1 },
      }).text,
    ).toContain('1 problem apne dum par. Vaada poora hua.');
  });

  it('a push carries Rumi’s line only from a row the reminder job marked', () => {
    const row = {
      id: 'n1',
      type: 'UPCOMING_BLOCK',
      title: 'x',
      dedupeKey: 'u:UPCOMING_BLOCK:e:o',
    };
    expect(JSON.parse(pushPayload(row)).body).toBe(
      'A planned block starts soon.',
    );
    expect(
      JSON.parse(
        pushPayload({
          ...row,
          metadata: { source: 'rumi-reminder', push: 'Line.' },
        }),
      ).body,
    ).toBe('Line.');
    expect(rumiPushText({ push: 'Line.' })).toBeNull();
    expect(rumiPushText({ source: 'rumi-reminder', push: 5 })).toBeNull();
    expect(
      rumiPushText({ source: 'rumi-reminder', push: 'x'.repeat(900) }),
    ).toHaveLength(300);
  });

  it('gives a calendar event Google’s own popup thirty minutes before', () => {
    const b = {
      id: 'blk',
      title: 'DSA',
      category: 'DSA',
      plannedStart: t('09:00'),
      plannedEnd: t('10:00'),
    };
    const popup = {
      useDefault: false,
      overrides: [{ method: 'popup', minutes: 30 }],
    };
    expect(eventBody(b as never, 'America/Toronto').reminders).toEqual(popup);
    expect(eventPatch(b as never, 'America/Toronto').reminders).toEqual(popup);
  });
});
