import { describe, it, expect } from 'vitest';
import { leadWords, ringsToday } from '../src/features/settings/domain';

/**
 * Settings' own lines. Until WI-165 this file held the header's record line and a reminder
 * row's "21:30 · On"; both left the page with the redraw (the summary line is gone, and a row
 * shows its switch), so their tests left with them. What rings today took their place.
 */
describe('what still rings today (WI-165, the owner’s decision 7)', () => {
  const zone = 'America/Toronto';
  // 08:00 in Toronto on Fri 11 Dec 2026.
  const now = new Date('2026-12-11T13:00:00Z');
  const at = (hhmm: string) => new Date(`2026-12-11T${hhmm}:00-05:00`);
  const all = {
    now,
    zone,
    plan: true,
    goal: true,
    wrap: true,
    starts: [at('10:00'), at('13:00')],
    revision: { on: true, time: '18:00' },
    own: [at('16:05')],
  };

  it('lists each reminder with the time it would come, by the job’s own leads', () => {
    expect(ringsToday(all)).toBe(
      'Plan 9:00 AM · Goal 9:30 AM, 12:30 PM · Revision 6:00 PM if something is due · Wrap 9:00 PM if something is left · Yours 4:05 PM',
    );
  });

  it('leaves out what is switched off and what has already passed', () => {
    // 12:45: the plan and the first goal's reminder are behind; the second goal's is not
    // (12:30 has passed too, so only what is ahead stays).
    const later = { ...all, now: new Date('2026-12-11T17:45:00Z') };
    expect(ringsToday(later)).toBe(
      'Revision 6:00 PM if something is due · Wrap 9:00 PM if something is left · Yours 4:05 PM',
    );
    expect(
      ringsToday({ ...all, plan: false, goal: false, wrap: false, own: [] }),
    ).toBe('Revision 6:00 PM if something is due');
  });

  it('says so when nothing more will ring', () => {
    expect(
      ringsToday({
        ...all,
        starts: [],
        revision: { on: false, time: '18:00' },
        own: [],
      }),
    ).toBe('Nothing more rings today');
    // A day with no goal has no plan, goal or wrap reminder to promise.
    expect(
      ringsToday({
        ...all,
        starts: [],
        revision: { on: false, time: '18:00' },
      }),
    ).toBe('Yours 4:05 PM');
  });

  it('counts the goals past three instead of listing them', () => {
    expect(
      ringsToday({
        ...all,
        plan: false,
        wrap: false,
        revision: { on: false, time: '18:00' },
        own: [],
        starts: [
          at('10:00'),
          at('11:00'),
          at('12:00'),
          at('14:00'),
          at('15:00'),
        ],
      }),
    ).toBe('Goal 9:30 AM, 10:30 AM, 11:30 AM and 2 more');
  });
});

describe('an interview reminder’s lead (WI-165)', () => {
  it('is said in hours where it is whole hours', () => {
    expect(leadWords(60)).toBe('1 hour');
    expect(leadWords(180)).toBe('3 hours');
    expect(leadWords(45)).toBe('45 min');
    expect(leadWords(90)).toBe('90 min');
  });
});
