import { describe, expect, it } from 'vitest';
import {
  itemIsDue,
  itemLadder,
  itemLadderStart,
  itemStateText,
  itemStepData,
  revises,
} from '../src/features/roadmap/ladder';
import {
  DEFAULT_SCENARIOS,
  promptChoices,
  type Scenario,
} from '../src/features/roadmap/prompt';
import { currentStudy } from '../src/features/roadmap/domain';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  COVERS_MAX,
  coversLine,
  partLabel,
  partName,
  shownRows,
  startLength,
  weekLabel,
} from '../src/features/roadmap/week-items-domain';
import { shownTitle } from '../src/lib/item-href';
import { PSE_SCENARIOS } from '../scripts/lib/pse-curriculum';

/** WI-159: the Roadmap redesign's rules, pure. */
const zone = 'America/Toronto';
const done = (startedOn: string | null, outcomes: string[] = []) => ({
  status: 'DONE',
  completedAt: new Date('2026-12-01T17:00:00Z'),
  nextRevisionAt: null as Date | null,
  revisionStartedOn: null as Date | null,
  revisionOutcomes: outcomes,
  ...(startedOn ? itemLadderStart(startedOn) : {}),
});

describe("a roadmap's revision is the owner's ladder (ADR-040)", () => {
  it('falls on +3, +7 and +14 days from Done; due only once its day comes', () => {
    const item = done('2026-12-01');
    const on = { revisionOn: true };
    const at = (today: string) => itemLadder(item, on, today, zone)!;
    expect(at('2026-12-01').steps.map((s) => s.day)).toEqual([
      '2026-12-04',
      '2026-12-08',
      '2026-12-15',
    ]);
    expect(at('2026-12-03').dueStep).toBeNull();
    expect(at('2026-12-04').dueStep).toBe(1);
    // Never missed: a step left open stays due, and the first open one is named.
    expect(at('2026-12-20').steps.every((s) => s.due)).toBe(true);
    expect(at('2026-12-20').word).toMatchObject({ text: 'R1 · Fri 4 Dec' });
    expect(itemIsDue(item, '2026-12-03')).toBe(false);
    expect(itemIsDue(item, '2026-12-04')).toBe(true);
  });
  it('takes Completed and Not completed in any order, and back', () => {
    const item = done('2026-12-01');
    const third = itemStepData(item, 3, true, zone);
    expect(third).toMatchObject({
      revisionOutcomes: ['', '', 'done'],
      revisionStage: 1,
      nextRevisionAt: new Date('2026-12-04'),
    });
    const first = itemStepData({ ...item, ...third }, 1, true, zone);
    expect(first).toMatchObject({
      revisionOutcomes: ['done', '', 'done'],
      nextRevisionAt: new Date('2026-12-08'),
    });
    const back = itemStepData({ ...item, ...first }, 3, false, zone);
    expect(back.revisionOutcomes).toEqual(['done', '', '']);
    const all = itemStepData(
      { ...item, ...itemStepData({ ...item, ...first }, 2, true, zone) },
      3,
      true,
      zone,
    );
    expect(all).toMatchObject({ revisionStage: 3, nextRevisionAt: null });
    expect(() =>
      itemStepData({ ...item, status: 'IN_PROGRESS' }, 1, true, zone),
    ).toThrow('when you mark it done');
    expect(() => itemStepData(item, 4, true, zone)).toThrow('1, 2 or 3');
  });
  it('is nothing on a roadmap whose revision is off, and never on a reading', () => {
    const item = done('2026-12-01');
    expect(revises({ revisionOn: false })).toBe(false);
    expect(revises(null)).toBe(false);
    expect(
      itemLadder(item, { revisionOn: false }, '2026-12-20', zone),
    ).toBeNull();
    expect(
      itemLadder(
        { ...item, practiceRole: 'RESOURCE' },
        { revisionOn: true },
        '2026-12-20',
        zone,
      ),
    ).toBeNull();
    expect(itemIsDue({ ...item, practiceRole: 'RESOURCE' }, '2026-12-20')).toBe(
      false,
    );
    // A problem's item revises in Practice (ADR-025).
    expect(
      itemLadder(
        { ...item, dsaProblemId: 'p1' },
        { revisionOn: true },
        '2026-12-20',
        zone,
      ),
    ).toBeNull();
    // Not done: no ladder to show.
    expect(
      itemLadder(
        { ...item, status: 'IN_PROGRESS' },
        { revisionOn: true },
        '2026-12-20',
        zone,
      ),
    ).toBeNull();
  });
  it('reads a Practice lesson done before WI-159 from its day, due by its stored date', () => {
    const lesson = {
      ...done(null),
      // The old schedule's date, seven days after Done.
      nextRevisionAt: new Date('2026-12-08'),
    };
    const practice = { key: 'dsa-patterns', surface: 'PRACTICE' };
    expect(revises(practice)).toBe(true);
    const before = itemLadder(lesson, practice, '2026-12-05', zone)!;
    expect(before.steps.map((s) => s.day)).toEqual([
      '2026-12-04',
      '2026-12-08',
      '2026-12-15',
    ]);
    // The row, the bell and the reminder agree: not due until the stored date.
    expect(before.dueStep).toBeNull();
    expect(itemIsDue(lesson, '2026-12-05')).toBe(false);
    const on = itemLadder(lesson, practice, '2026-12-09', zone)!;
    expect(on.steps.filter((s) => s.due).map((s) => s.n)).toEqual([1]);
    // Its first change stores the ladder from the day it was done.
    expect(itemStepData(lesson, 1, true, zone)).toMatchObject({
      revisionStartedOn: new Date('2026-12-01'),
      revisionOutcomes: ['done', '', ''],
      nextRevisionAt: new Date('2026-12-08'),
    });
  });
  it("says the row's state in words: Due since, Done, Started", () => {
    const item = done('2026-11-25');
    const ladder = itemLadder(item, { revisionOn: true }, '2026-12-07', zone);
    expect(itemStateText(item, ladder, '2026-12-07', zone)).toEqual({
      text: 'Due since 28 Nov',
      due: true,
    });
    expect(itemStateText(item, null, '2026-12-07', zone)).toEqual({
      text: 'Done 1 Dec',
      due: false,
    });
  });
});

describe('the study prompt: one copy and three follow-ups (decision 3)', () => {
  it('offers an exercise roadmap Hint, Review my work and Debrief', () => {
    const { main, followUps } = promptChoices(PSE_SCENARIOS);
    expect(main?.id).toBe('generate');
    expect(followUps.map((s) => s.id)).toEqual(['hint', 'review', 'debrief']);
  });
  it('offers a concept roadmap Explain my doubt, Active recall and Interview questions', () => {
    const concept: Scenario[] = [
      { id: 'start', name: 'Start or continue', intro: '.' },
      { id: 'research', name: 'Research deeper', intro: '.' },
      { id: 'questions', name: 'Interview questions', intro: '.' },
      { id: 'quiz-me', name: 'Active recall', intro: '.' },
      { id: 'doubt', name: 'Explain my doubt differently', intro: '.' },
    ];
    const { main, followUps } = promptChoices(concept);
    expect(main?.id).toBe('start');
    expect(followUps.map((s) => s.name)).toEqual([
      'Explain my doubt differently',
      'Active recall',
      'Interview questions',
    ]);
    // The built-in list has no recall stage: the next in order fills the third place.
    expect(promptChoices(DEFAULT_SCENARIOS).followUps.map((s) => s.id)).toEqual(
      ['doubt', 'questions', 'research'],
    );
    expect(promptChoices([])).toEqual({ main: null, followUps: [] });
  });
});

describe('the screen says less (X, U, S, paging)', () => {
  it('leaves a code prefix out of a title, and nothing else', () => {
    expect(shownTitle('PSE-03 · Read a failing test')).toBe(
      'Read a failing test',
    );
    expect(shownTitle('DSA-112 · Two pointers')).toBe('Two pointers');
    expect(shownTitle('15. 3Sum')).toBe('15. 3Sum');
    expect(shownTitle('HTTP · caching')).toBe('HTTP · caching');
  });
  it('calls a group a Part and keeps its own name', () => {
    expect(partName('Week 1 · Internet & network foundations')).toBe(
      'Internet & network foundations',
    );
    expect(partName('03 · Debugging & Bug Squash')).toBe(
      'Debugging & Bug Squash',
    );
    expect(partName('Section 2: Storage')).toBe('Storage');
    expect(partName('Building blocks')).toBe('Building blocks');
    expect(partName('2026')).toBe('2026');
    expect(partLabel(0)).toBe('Part 01');
    expect(partLabel(9)).toBe('Part 10');
  });
  it('says an item is one of this week’s goals, with its day when it has one', () => {
    // WI-167 (T1-13): no tick, which read as done on an item that is not.
    expect(weekLabel('2026-12-08')).toBe('This week · Tue');
    expect(weekLabel(null)).toBe('This week');
  });
  it('picks Start’s length from the estimate when it is one of the lengths', () => {
    expect(startLength(90)).toBe(90);
    expect(startLength(40)).toBe(25);
    expect(startLength(null)).toBe(25);
  });
  it('draws a long part fifty at a time, far enough for the row that opens', () => {
    expect(shownRows(40, undefined)).toBe(40);
    expect(shownRows(58, undefined)).toBe(58);
    expect(shownRows(265, undefined)).toBe(50);
    expect(shownRows(265, '100')).toBe(100);
    expect(shownRows(265, 'all')).toBe(265);
    expect(shownRows(265, '900')).toBe(265);
    expect(shownRows(265, 'x')).toBe(50);
    // The Continue item at row 120 is drawn.
    expect(shownRows(265, undefined, 119)).toBe(150);
  });
  it('banners the roadmap in use with its part, count and next item', () => {
    const roadmaps = [
      {
        id: 'backend',
        title: 'Backend engineering',
        archivedAt: null,
        next: { id: 'b1', title: 'HTTP', section: 'Week 1 · Basics' },
        items: [{ completedAt: null, lastRevisedAt: null }],
        sections: [{ name: 'Week 1 · Basics', total: 8, done: 0 }],
      },
      {
        id: 'pse',
        title: 'Practical Software Engineering',
        archivedAt: null,
        next: {
          id: 'p5',
          title: 'PSE-05 · Retry',
          section: '02 · Reliability',
        },
        items: [
          {
            completedAt: new Date('2026-12-05T15:00:00Z'),
            lastRevisedAt: null,
          },
        ],
        sections: [
          { name: '01 · Foundations', total: 4, done: 4 },
          { name: '02 · Reliability', total: 5, done: 1 },
        ],
      },
    ];
    expect(currentStudy(roadmaps)).toEqual({
      roadmapId: 'pse',
      roadmap: 'Practical Software Engineering',
      part: '02 · Reliability',
      partIndex: 1,
      done: 1,
      total: 5,
      next: { id: 'p5', title: 'PSE-05 · Retry' },
      href: '/roadmap/pse?section=02%20%C2%B7%20Reliability#item-p5',
    });
    // Everything done everywhere: no banner.
    expect(
      currentStudy(roadmaps.map((r) => ({ ...r, next: null }))),
    ).toBeNull();
  });
});

describe("an open item says what it covers in one line (WI-159's polish)", () => {
  it('joins the points with " · " and drops a closing full stop', () => {
    expect(
      coversLine([
        'What it is and why it exists.',
        'The mechanism, step by step',
        ' Trade-offs and failure modes ',
      ]),
    ).toEqual({
      text: 'What it is and why it exists · The mechanism, step by step · Trade-offs and failure modes',
      short: null,
    });
  });
  it('shows no line for an item with no scope', () => {
    expect(coversLine([])).toBeNull();
    expect(coversLine(['', '  '])).toBeNull();
  });
  it('keeps the whole points that fit when the line is long, and "more" has the rest', () => {
    const points = Array.from(
      { length: 8 },
      (_, i) => `Point number ${i + 1} about the topic`,
    );
    const line = coversLine(points)!;
    expect(line.text).toBe(points.join(' · '));
    expect(line.text.length).toBeGreaterThan(COVERS_MAX);
    expect(line.short).toMatch(/\u00a0…$/);
    const kept = line.short!.replace(/\u00a0…$/, '');
    expect(kept.length).toBeLessThanOrEqual(COVERS_MAX);
    // Whole points only: the short line is the full line's start, cut at a separator.
    expect(line.text.startsWith(`${kept} · `)).toBe(true);
  });
  it('cuts one long point after a clause, never inside a word', () => {
    const one =
      'Base case and recursive case; what a stack frame holds; tracing a call tree by hand; returning a value versus mutating shared state; when recursion depth becomes a problem and how to convert it to a loop';
    const line = coversLine([one])!;
    expect(line.short).toBe(
      'Base case and recursive case; what a stack frame holds; tracing a call tree by hand; returning a value versus mutating shared state\u00a0…',
    );
    const words = coversLine(['word '.repeat(60).trim()])!;
    expect(words.short).toMatch(/^(word )*word\u00a0…$/);
  });
});

describe("an open item's controls (WI-159's polish)", () => {
  const list = readFileSync(
    join(process.cwd(), 'src/features/roadmap/item-list.tsx'),
    'utf8',
  );
  // WI-162 (audit F), on purpose: Rumi's tools sit straight in the ⋯ under a "Rumi" label (no
  // "Ask Rumi" middle panel); the rest follow in WI-159's order.
  it('has Rumi’s tools, then Add to this week, Asked, Edit and Remove in its ⋯, in that order', () => {
    const menu = list.slice(
      list.indexOf('<MoreMenu label={`More for ${r.title}`}'),
    );
    const body = menu.slice(0, menu.indexOf('</MoreMenu>'));
    const entries = [
      ...body.matchAll(
        />\s*(Add to this week|Asked in an interview|Edit|Remove|[A-Z][^<>{}]*?)\s*</g,
      ),
    ].map((m) => m[1].trim());
    expect(entries).toEqual([
      'Add to this week',
      'Asked in an interview',
      'Edit',
      'Remove',
    ]);
    expect(body.indexOf('aria-label={AGENT_NAME}')).toBeGreaterThan(-1);
    expect(body.indexOf('rumi.map(')).toBeLessThan(
      body.indexOf('Add to this week'),
    );
    expect(list).not.toMatch(/item-rumi:/);
  });
  it('copies the study prompt in one press, its follow-ups under "More prompts"', () => {
    expect(list).toMatch(
      /data-copy-prompt\s*onClick=\{\(\) => void copy\(r, prompt\.main!\)\}/,
    );
    expect(list).toMatch(/label="More prompts"/);
    expect(list).toMatch(/'Copied · paste it into Claude or ChatGPT'/);
    expect(list).not.toMatch(/Copy the study prompt|Copy: /);
  });
  it('keeps Links & note for the links and the note, and no Details', () => {
    expect(list).toMatch(/Links &amp; note/);
    expect(list).not.toMatch(/>\s*Details\s*</);
    expect(list).toMatch(
      /const hasMore = r\.links\.length > 0 \|\| !!r\.learn \|\| !!r\.notes;/,
    );
  });
});
