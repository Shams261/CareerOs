import { describe, expect, it } from 'vitest';
import { quietYesterday, recentFacts } from '../src/features/today/domain';
import { completedLine } from '../src/features/schedule/row';
import {
  openTemplates,
  routineTemplates,
} from '../src/features/schedule/templates';
import { localInstant } from '../src/lib/time';

const zone = 'America/Toronto';
const today = '2026-10-28';
const at = (d: string, t: string) => localInstant(d, t, zone);
describe('Facts on Today (WI-059)', () => {
  const block = (day: string, status = 'PLANNED', sessions = 0) => ({
    day,
    status,
    plannedStart: at(day, '07:00'),
    plannedEnd: at(day, '08:30'),
    sessions,
  });
  it('counts yesterday and the week as facts, and says when yesterday was quiet', () => {
    const facts = recentFacts({
      past: [
        block('2026-10-26', 'COMPLETED', 1),
        block('2026-10-27'),
        block('2026-10-27'),
        block('2026-10-27', 'CANCELLED'),
      ],
      todayBlocks: [
        {
          status: 'PLANNED',
          plannedStart: at(today, '20:00'),
          plannedEnd: at(today, '21:00'),
        },
      ],
      sessions: [
        {
          startedAt: at('2026-10-26', '07:00'),
          endedAt: at('2026-10-26', '08:15'),
        },
      ],
      monday: '2026-10-26',
      yesterday: '2026-10-27',
      now: at(today, '09:00'),
    });
    expect(facts.yesterday).toEqual({ planned: 2, recorded: 0 });
    expect(quietYesterday(facts)).toBe(true);
    expect(facts.week).toMatchObject({
      recordedMinutes: 75,
      plannedMinutes: 330,
    });
    // Yesterday's goals were let go already: nothing is left to take, so no offer.
    const letGo = recentFacts({
      past: [block('2026-10-27', 'SKIPPED'), block('2026-10-27', 'SKIPPED')],
      todayBlocks: [],
      sessions: [],
      monday: '2026-10-26',
      yesterday: '2026-10-27',
      now: at(today, '09:00'),
    });
    expect(letGo.yesterday).toEqual({ planned: 2, recorded: 0 });
    expect(quietYesterday(letGo)).toBe(false);
    // Nothing planned yesterday: no yesterday fact, and not quiet.
    const none = recentFacts({
      past: [],
      todayBlocks: [],
      sessions: [],
      monday: '2026-10-26',
      yesterday: '2026-10-27',
      now: at(today, '09:00'),
    });
    expect(quietYesterday(none)).toBe(false);
    expect(none.yesterday).toBeFalsy();
    expect(none.week.plannedMinutes || none.week.recordedMinutes).toBeFalsy();
  });

  it('names the recorded time and the next block after Complete', () => {
    expect(completedLine(45, { title: 'System design', at: '20:00' })).toBe(
      'Done · 45 min recorded. Next: System design at 20:00.',
    );
    expect(completedLine(0, null)).toBe('Done.');
  });
});

describe('Routine templates (WI-059, WI-153)', () => {
  const general = [
    'Morning study',
    'Deep work',
    'Exercise',
    'Reading',
    'Weekly planning',
  ];
  it('offers general ones to anyone, then the coding and the job ones by area', () => {
    const titles = (practice: boolean, jobs: boolean) =>
      routineTemplates({ practice, jobs }).map((t) => t.title);
    expect(titles(false, false)).toEqual(general);
    expect(titles(true, false)).toEqual([
      ...general,
      'DSA practice',
      'System design',
      'Code review and bug squash',
    ]);
    expect(titles(false, true)).toEqual([
      ...general,
      'Behavioural stories',
      'Job search',
    ]);
    expect(titles(true, true)).toEqual([
      ...general,
      'DSA practice',
      'System design',
      'Code review and bug squash',
      'Behavioural stories',
      'Job search',
    ]);
  });
  it('hides what the owner already has', () => {
    expect(
      openTemplates(
        [
          { title: 'DSA', category: 'DSA' },
          { title: 'behavioural  stories', category: 'PERSONAL' },
          { title: 'reading', category: 'Books' },
        ],
        { practice: true, jobs: true },
      ).map((t) => t.key),
    ).toEqual([
      'morning-study',
      'deep-work',
      'exercise',
      'weekly-planning',
      'system-design',
      'code-review',
      'job-search',
    ]);
    // An area that is off offers nothing of its own.
    expect(
      openTemplates([], { practice: false, jobs: false }).map((t) => t.key),
    ).not.toContain('dsa');
  });
});
