import { describe, expect, it } from 'vitest';
import {
  anyMoment,
  momentOn,
  preferenceSends,
  remindersDue,
  reminderText,
  weekWords,
  wrapDelivery,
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
    expect(text.body).toContain('9:00 AM DSA practice · 2:00 PM System design');
    expect(text.body).toContain('Streak: Day 6. Aaj ka din abhi khula hai.');
    expect(text.body).toContain('“Well begun is half done.” — Aristotle');
    expect(text.push).toContain('Aaj 2 goals hain, pehla 9:00 AM par.');
    expect(text.push).not.toMatch(/DSA practice|System design/);
  });

  it('writes the coming block and the passed start the same way', () => {
    const soon = reminderText(
      { kind: 'soon', block: day[1] },
      { ...ctx, now: t('13:35') },
    );
    expect(soon.title).toBe('25 minute mein: System design');
    expect(soon.push).toMatch(/^2:00 PM ka goal 25 minute mein shuru hoga\./);
    const late = reminderText(
      { kind: 'late', block: day[0] },
      { ...ctx, now: t('09:12'), streak: { current: 0, todayCounts: false } },
    );
    expect(late.body).toContain(
      'DSA practice 9:00 AM par shuru hona tha. 12 minute nikal gaye',
    );
    expect(late.push).toMatch(
      /^9:00 AM ka goal shuru nahi hua\. 12 minute nikal gaye\./,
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
      'Aaj ka din gin liya gaya: 50 minute record hue. Streak: Day 6. Kal pehla goal 9:00 AM par hai.',
    );
    const open = wrapText({
      streak: { current: 6, todayCounts: false },
      todayMinutes: 12,
      tomorrowFirst: null,
      week: { counted: 3 },
    });
    expect(open.title).toBe('Aaj abhi khula hai');
    expect(open.text).toContain('12 of 25 minute');
    expect(open.text).toContain('warna Day 6 yahin rukega');
    expect(open.text).toContain('Kal ke liye koi goal nahi hai');
    // WI-157 (ADR-039): a Sunday with no goals tells the week in days counted, never in
    // sessions against a commitment.
    expect(open.text).toContain('Is hafte: 7 mein se 3 din gine gaye.');
    const one = wrapText({
      streak: { current: 1, todayCounts: true },
      todayMinutes: 30,
      tomorrowFirst: '08:00',
      week: { counted: 1 },
    }).text;
    expect(one).toContain('Is hafte: 7 mein se 1 din gina gaya.');
    for (const text of [open.text, one]) {
      expect(text).not.toMatch(/session|Vaad/);
    }
  });

  it('counts this week’s goals in the plan and the wrap, never a title (WI-152)', () => {
    const week = { total: 5, done: 2, left: 3, daysLeft: 4 };
    // The morning counts today; the evening counts the days after it.
    expect(weekWords(week)).toBe(
      'Is hafte: 5 mein se 2 goals ho gaye, 3 bache, 4 din baaki.',
    );
    expect(weekWords(week, true)).toBe(
      'Is hafte: 5 mein se 2 goals ho gaye, 3 bache, 3 din baaki.',
    );
    expect(weekWords({ total: 3, done: 1, left: 2, daysLeft: 1 }, true)).toBe(
      'Is hafte: 3 mein se 1 goal ho gaya, 2 bache, hafta aaj khatam hota hai.',
    );
    expect(weekWords({ total: 2, done: 2, left: 0, daysLeft: 3 })).toBe(
      'Is hafte: 2 mein se 2 goals ho gaye. Hafte ke goals poore hue.',
    );
    // A week with no goals adds nothing.
    expect(weekWords({ total: 0, done: 0, left: 0, daysLeft: 5 })).toBe('');
    expect(weekWords(null)).toBe('');
    const [plan] = remindersDue({
      blocks: day,
      now: t('08:00'),
      running: false,
      off: false,
    });
    const text = reminderText(plan, { ...ctx, now: t('08:00'), week });
    for (const words of [text.body, text.push])
      expect(words).toContain('3 bache, 4 din baaki.');
    expect(text.push).not.toMatch(/DSA practice|System design/);
    // In the wrap the goals' count is the week's one line, on a Sunday too.
    const wrap = wrapText({
      streak: { current: 6, todayCounts: true },
      todayMinutes: 50,
      tomorrowFirst: '09:00',
      week: { counted: 3 },
      goals: week,
    });
    expect(wrap.text).toContain('3 bache, 3 din baaki.');
    expect(wrap.text).not.toContain('sessions');
  });

  it('sends the evening wrap to the lock screen only as a recovery (WI-152)', () => {
    const base = {
      unrecorded: 1,
      todayCounts: false,
      running: false,
      rested: false,
      closed: false,
      quiet: false,
    };
    // Something planned still has no record and nothing was logged: the one evening push.
    expect(wrapDelivery(base)).toBe('push');
    // Nothing was planned, or everything has a record: a summary in the inbox, no push.
    expect(wrapDelivery({ ...base, unrecorded: 0 })).toBe('inbox');
    // Work was already logged today.
    expect(wrapDelivery({ ...base, todayCounts: true })).toBe('inbox');
    expect(wrapDelivery({ ...base, quiet: true })).toBe('inbox');
    // A running session is never interrupted; the wrap waits for it.
    expect(wrapDelivery({ ...base, running: true })).toBe('wait');
    // A rest day and a closed day get nothing.
    expect(wrapDelivery({ ...base, rested: true })).toBe('none');
    expect(wrapDelivery({ ...base, closed: true })).toBe('none');
  });

  it('a push carries Rumi’s line only from a row the reminder job marked', () => {
    const row = {
      id: 'n1',
      type: 'UPCOMING_BLOCK',
      title: 'x',
      dedupeKey: 'u:UPCOMING_BLOCK:e:o',
    };
    expect(JSON.parse(pushPayload(row)).body).toBe(
      'A planned goal starts soon.',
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

describe('the four reminders, each with its own switch (WI-153)', () => {
  const all = {
    remindPlan: true,
    remindGoal: true,
    remindWrap: true,
    practiceOn: true,
    jobsOn: true,
  };
  const moments = ['plan', 'soon', 'late', 'wrap'] as const;
  const onFor = (s: typeof all) => moments.filter((m) => momentOn(s, m));

  it('turns each moment off by itself; soon and late are both the Goal reminder', () => {
    expect(onFor(all)).toEqual(['plan', 'soon', 'late', 'wrap']);
    expect(onFor({ ...all, remindPlan: false })).toEqual([
      'soon',
      'late',
      'wrap',
    ]);
    expect(onFor({ ...all, remindGoal: false })).toEqual(['plan', 'wrap']);
    expect(onFor({ ...all, remindWrap: false })).toEqual([
      'plan',
      'soon',
      'late',
    ]);
    // The job reads the day for Rumi while any one is on, and not at all with none.
    expect(anyMoment({ ...all, remindPlan: false, remindGoal: false })).toBe(
      true,
    );
    expect(
      anyMoment({
        ...all,
        remindPlan: false,
        remindGoal: false,
        remindWrap: false,
      }),
    ).toBe(false);
  });

  it('sends only roadmap and topic revisions while Practice is off', () => {
    expect(preferenceSends('TECHNICAL_REVIEW', all)).toBe(true);
    expect(preferenceSends('DSA_REVISION', all)).toBe(true);
    const off = { ...all, practiceOn: false };
    expect(preferenceSends('TECHNICAL_REVIEW', off)).toBe(true);
    expect(preferenceSends('DSA_REVISION', off)).toBe(false);
  });

  it('sends no job reminder while Jobs is off', () => {
    expect(preferenceSends('JOB_FOLLOW_UP', all)).toBe(true);
    expect(preferenceSends('INTERVIEW', all)).toBe(true);
    const off = { ...all, jobsOn: false };
    expect(preferenceSends('JOB_FOLLOW_UP', off)).toBe(false);
    expect(preferenceSends('INTERVIEW', off)).toBe(false);
  });

  it('never sends a retired kind, whatever is switched on', () => {
    for (const type of [
      'DAILY_PROGRESS',
      'MISSED_CHECK_IN',
      'UPCOMING_BLOCK',
      'OVERDUE_TASK',
      'WEEKLY_REVIEW',
    ])
      expect(preferenceSends(type, all)).toBe(false);
  });
});
