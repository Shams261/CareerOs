import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
import { sprintReportHtml } from '../src/features/sprint/report-html';
import {
  areaBubbles,
  daysBetween,
  defaultSprintName,
  emptyStretch,
  reportBubbles,
  reportFacts,
  sprintChip,
  sprintEndLine,
  sprintStatus,
  stretchLine,
  timeWords,
  type SprintReport,
} from '../src/features/sprint/domain';

const report = (over: Partial<SprintReport> = {}): SprintReport => ({
  startedOn: '2026-11-12',
  endedOn: '2026-12-12',
  days: 31,
  goals: { listed: 22, done: 14 },
  daysCounted: 19,
  bestRun: 9,
  minutes: 26 * 60,
  byKind: [{ kind: 'DSA', minutes: 26 * 60 }],
  problemsSolved: 12,
  attempts: 15,
  lessonsDone: 4,
  itemsDone: 2,
  applications: 3,
  rounds: 1,
  goalsDone: ['Two Sum'],
  targets: ['Offer by March'],
  notes: 1,
  ...over,
});
const none = report({
  goals: { listed: 0, done: 0 },
  daysCounted: 0,
  bestRun: 0,
  minutes: 0,
  byKind: [],
  problemsSolved: 0,
  attempts: 0,
  lessonsDone: 0,
  itemsDone: 0,
  applications: 0,
  rounds: 0,
  goalsDone: [],
  targets: [],
  notes: 0,
});

describe('sprints (WI-169)', () => {
  it('counts the day of a sprint with a length, and when it ends', () => {
    const s = { startedOn: '2026-12-10', days: 7 };
    expect(sprintStatus(s, '2026-12-10')).toEqual({
      day: 1,
      of: 7,
      ended: false,
    });
    expect(sprintStatus(s, '2026-12-16')).toEqual({
      day: 7,
      of: 7,
      ended: false,
    });
    expect(sprintStatus(s, '2026-12-17')).toEqual({
      day: 7,
      of: 7,
      ended: true,
    });
    expect(sprintChip({ day: 3, of: 7 })).toBe('Day 3 of 7');
  });
  it('has no status without a length or a first day, or before the first day', () => {
    expect(
      sprintStatus({ startedOn: '2026-12-10', days: null }, '2026-12-12'),
    ).toBeNull();
    expect(sprintStatus({ startedOn: null, days: 7 }, '2026-12-12')).toBeNull();
    expect(
      sprintStatus({ startedOn: '2026-12-13', days: 7 }, '2026-12-12'),
    ).toBeNull();
  });
  it('counts calendar days across a DST change', () => {
    expect(daysBetween('2026-11-01', '2026-11-02')).toBe(1);
    expect(daysBetween('2026-03-07', '2026-03-09')).toBe(2);
  });
  it('says the stretch in one line and leaves out what is empty', () => {
    expect(stretchLine(report())).toBe(
      '12 Nov – 12 Dec · 31 days · 14 of 22 goals · 19 days counted · best streak 9 · 26 h recorded',
    );
    expect(
      stretchLine(report({ ...none, startedOn: '2026-12-12', days: 1 })),
    ).toBe('12 Dec · 1 day');
    expect(emptyStretch(none)).toBe(true);
    expect(emptyStretch(report())).toBe(false);
  });
  it('names a sprint by its number and dates', () => {
    expect(defaultSprintName(0, report())).toBe('Sprint 1 · 12 Nov – 12 Dec');
    expect(defaultSprintName(2, report())).toBe('Sprint 3 · 12 Nov – 12 Dec');
  });
  it('says time and the end in words', () => {
    expect(timeWords(45)).toBe('45 min');
    expect(timeWords(180)).toBe('3 h');
    expect(timeWords(1590)).toBe('26 h 30 min');
    expect(sprintEndLine(7)).toBe('7 days are done.');
    expect(sprintEndLine(1)).toBe('1 day is done.');
  });
  it('lists only the facts with something in them', () => {
    expect(reportFacts(none)).toEqual([]);
    expect(reportFacts(report()).map(([k]) => k)).toContain('Problems solved');
  });
  it('escapes everything typed in the downloaded report', () => {
    const html = sprintReportHtml({
      name: '<script>alert(1)</script>',
      note: '"><img src=x onerror=alert(1)>',
      report: report({
        goalsDone: ['<b>bold</b>'],
        targets: ["O'Reilly & co"],
      }),
    });
    expect(html).not.toContain('<script>alert');
    expect(html).not.toContain('<img');
    expect(html).not.toContain('<b>bold');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('O&#39;Reilly &amp; co');
  });
  it('colours each bubble by how well it went, never red, and leaves out the empty ones', () => {
    const tones = Object.fromEntries(
      reportBubbles(
        report({ goals: { listed: 10, done: 9 }, daysCounted: 10, bestRun: 3 }),
      ).map((b) => [b.label, b.tone]),
    );
    expect(tones['Goals done']).toBe('gold');
    expect(tones['Days counted']).toBe('good');
    expect(tones['Best streak']).toBe('good');
    expect(tones['Time recorded']).toBe('gold');
    expect(reportBubbles(none)).toEqual([]);
    expect(reportBubbles(report()).map((b) => b.label)).toEqual(
      reportFacts(report()).map(([k]) => k),
    );
  });
  it('gives every fact its own colour', () => {
    const keys = reportBubbles(report()).map((b) => b.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toHaveLength(9);
  });
  it('leaves a hidden area’s bubbles out of this sprint so far (WI-171, ADR-037)', () => {
    const all = reportBubbles(report());
    const keys = (areas: { practice: boolean; jobs: boolean }) =>
      areaBubbles(all, areas).map((b) => b.key);
    expect(keys({ practice: true, jobs: true })).toEqual(all.map((b) => b.key));
    expect(keys({ practice: false, jobs: true })).not.toContain('problems');
    expect(keys({ practice: false, jobs: true })).not.toContain('lessons');
    expect(keys({ practice: true, jobs: false })).not.toContain('apps');
    expect(keys({ practice: true, jobs: false })).not.toContain('rounds');
    // The rest stay: goals, days, the streak, time and roadmap items are no area's.
    expect(keys({ practice: false, jobs: false })).toEqual([
      'goals',
      'days',
      'streak',
      'time',
      'items',
    ]);
  });
  it('a Target or a note alone is worth keeping, as Start fresh deletes it', () => {
    expect(emptyStretch({ ...none, targets: ['Land a backend job'] })).toBe(
      false,
    );
    expect(emptyStretch({ ...none, notes: 2 })).toBe(false);
    expect(emptyStretch({ ...none, rounds: 1 })).toBe(false);
  });
});
