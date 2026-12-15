import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
import {
  closeTarget,
  closedMessage,
  tomorrowSlot,
} from '../src/features/close-day/domain';
import { ringsToday } from '../src/features/settings/domain';
import { dayJobSteps } from '../src/features/jobs/domain';
import { endedAt } from '../src/features/quicklog/service';
import { localInstant } from '../src/lib/time';

/**
 * WI-166: the final audit of 2026-12-11 and 12 (`output/review-10/`). Each test names the
 * finding it holds down.
 */
const zone = 'America/Toronto';

describe('work that ended before midnight is logged after it (T1-4)', () => {
  const user = { id: 'u', timezone: zone };
  it('reads a time later than now as last night when it is recent', () => {
    const now = localInstant('2026-12-12', '00:10', zone);
    expect(endedAt('23:30', user, now)).toEqual(
      localInstant('2026-12-11', '23:30', zone),
    );
    // Earlier today stays today.
    expect(endedAt('00:05', user, now)).toEqual(
      localInstant('2026-12-12', '00:05', zone),
    );
  });
  it('still refuses a time later than now that is not last night', () => {
    const now = localInstant('2026-12-12', '10:00', zone);
    expect(() => endedAt('21:00', user, now)).toThrow(
      'That end time is later than now',
    );
  });
});

describe('closing yesterday sends what is left to today (T1-3)', () => {
  it('goes to today for an earlier day, to tomorrow for today', () => {
    expect(closeTarget('2026-12-12', '2026-12-11')).toBe('2026-12-12');
    expect(closeTarget('2026-12-12', '2026-12-09')).toBe('2026-12-12');
    expect(closeTarget('2026-12-12', '2026-12-12')).toBe('2026-12-13');
    expect(closeTarget('2026-12-12')).toBe('2026-12-13');
  });
  it('never moves a goal to a time already gone today', () => {
    const block = {
      plannedStart: localInstant('2026-12-11', '09:00', zone),
      plannedEnd: localInstant('2026-12-11', '10:00', zone),
    };
    const now = localInstant('2026-12-12', '10:07', zone);
    const slot = tomorrowSlot(block, '2026-12-12', zone, [], now);
    expect(slot).toMatchObject({
      start: localInstant('2026-12-12', '10:15', zone),
      same: false,
    });
    // Its own time still ahead keeps it.
    const early = localInstant('2026-12-12', '00:20', zone);
    expect(tomorrowSlot(block, '2026-12-12', zone, [], early)).toMatchObject({
      start: localInstant('2026-12-12', '09:00', zone),
      same: true,
    });
  });
  it('says where they went', () => {
    const counts = { tomorrow: 2, letgo: 1, done: 0 };
    expect(closedMessage(counts, true)).toBe(
      'Day closed · 2 moved to today · 1 let go.',
    );
    expect(closedMessage(counts)).toBe(
      'Day closed · 2 moved to tomorrow · 1 let go.',
    );
  });
});

describe('Settings says what still rings today (T2-7, T1-1)', () => {
  const at = (hhmm: string) => new Date(`2026-12-11T${hhmm}:00-05:00`);
  const base = {
    zone,
    plan: false,
    goal: false,
    wrap: false,
    starts: [],
    revision: { on: false, time: '18:00' },
    own: [],
  };
  it("lists Jobs' follow-ups and interviews, a time gone as soon", () => {
    expect(
      ringsToday({
        ...base,
        now: at('15:00'),
        jobs: {
          follow: [at('14:00'), at('14:00')],
          interviews: [at('16:30')],
        },
      }),
    ).toBe('Job follow-up soon (2) · Interview 4:30 PM');
  });
  it('says the revision catch-up until today’s was made', () => {
    const late = {
      ...base,
      now: at('19:00'),
      revision: { on: true, time: '18:00' },
    };
    expect(ringsToday({ ...late, revisionSent: false })).toBe(
      'Revision soon if something is due',
    );
    expect(ringsToday({ ...late, revisionSent: true })).toBe(
      'Nothing more rings today',
    );
  });
  it('in quiet hours only the owner’s own ring; the rest is said to wait', () => {
    expect(
      ringsToday({
        ...base,
        now: at('22:30'),
        revision: { on: true, time: '18:00' },
        revisionSent: false,
        jobs: { follow: [at('22:00')], interviews: [] },
        own: [at('23:00')],
        quiet: { start: '22:00', end: '07:30' },
      }),
    ).toBe('Yours 11:00 PM · in quiet hours the rest waits in the bell');
  });
});

describe('a job step on Home and Goal follows Jobs’ "Your move" (T2-6)', () => {
  const today = '2026-12-11';
  const app = (id: string, owner: string, date: string) => ({
    id,
    company: id,
    stage: 'APPLIED',
    nextAction: 'Step',
    nextActionDate: new Date(`${date}T00:00:00Z`),
    actionOwner: owner,
  });
  it('shows a step not set as anyone’s, and a late one of theirs', () => {
    const list = dayJobSteps(
      [
        app('notset', 'NONE', today),
        app('theirs-late', 'COMPANY', '2026-12-10'),
        app('theirs-today', 'COMPANY', today),
      ],
      today,
      today,
    );
    expect(list.map((s) => s.app.id).sort()).toEqual(['notset', 'theirs-late']);
  });
});
