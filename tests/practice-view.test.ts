import { describe, expect, it } from 'vitest';
import {
  openPhase,
  practiceView,
  problemRow,
} from '../src/features/dsa/practice-view';
import { startLadder, withStep } from '../src/features/dsa/domain';

/**
 * WI-155, the owner's brief of 2026-12-06: phases as sections with the open one highlighted, no
 * pattern open by itself, a current pattern in bold, Start and Mark complete on every pattern,
 * and problems in a strict grid (name, difficulty, Solved, the revision state, the way out).
 */
const phases = {
  ESSENTIALS: { total: 133, solved: 13 },
  VARIATIONS: { total: 44, solved: 1 },
  ADVANCED: { total: 42, solved: 0 },
};
type Row = Parameters<typeof problemRow>[0];
const problem = (id: string, over: Partial<Row> = {}): Row => ({
  id,
  title: id.replace(/-/g, ' '),
  difficulty: 'MEDIUM',
  platform: 'LeetCode',
  attemptsCount: 0,
  nextRevisionAt: null,
  revisionStartedOn: null,
  revisionOutcomes: [],
  ...over,
});
const day = '2026-12-06';
const solvedOn = (start: string, over: Partial<Row> = {}) => ({
  attemptsCount: 1,
  ...startLadder(start),
  ...over,
});
const groups = [
  {
    topic: { id: 'foundations', name: 'Foundations' },
    label: 'Foundations',
    rows: [],
    learn: [
      { id: 'l1', title: 'How to use', status: 'DONE' },
      { id: 'l2', title: 'Complexity', status: 'NOT_STARTED' },
    ],
    total: 0,
    solved: 0,
    due: 0,
  },
  {
    topic: { id: 'arrays', name: 'Arrays & Hashing' },
    label: 'Arrays & Hashing',
    rows: [
      problem('contains-duplicate', solvedOn('2026-12-01')),
      problem('two-sum', { difficulty: 'EASY' }),
    ],
    learn: [{ id: 'l3', title: 'Arrays, recognise it', status: 'DONE' }],
    total: 17,
    solved: 9,
    due: 1,
  },
  {
    topic: { id: 'pointers', name: 'Two Pointers' },
    label: 'Two Pointers',
    rows: [problem('3sum')],
    learn: [],
    total: 6,
    solved: 0,
    due: 0,
  },
];
const view = (over: Partial<Parameters<typeof practiceView<Row>>[0]> = {}) =>
  practiceView<Row>({
    phases,
    open: 'ESSENTIALS',
    groups,
    currentTopicId: 'arrays',
    completed: new Set(),
    rowOf: (p) => problemRow(p, day, `https://leetcode.com/problems/${p.id}/`),
    ...over,
  });

describe('Practice as a view model (WI-155)', () => {
  it('opens the phase the address names, none for "none", else the current study’s', () => {
    expect(openPhase('variations', 'ESSENTIALS')).toBe('VARIATIONS');
    expect(openPhase('none', 'ESSENTIALS')).toBeNull();
    expect(openPhase(undefined, 'ADVANCED')).toBe('ADVANCED');
    expect(openPhase(undefined, null)).toBe('ESSENTIALS');
    expect(openPhase('all', 'VARIATIONS')).toBe('VARIATIONS');
  });
  it('draws three phase sections, one open, each pressing to open or close itself', () => {
    const v = view();
    expect(v.phases.map((p) => [p.label, p.open, p.href])).toEqual([
      ['Essentials', true, '/dsa?phase=none'],
      ['Variations', false, '/dsa?phase=variations'],
      ['Advanced', false, '/dsa?phase=advanced'],
    ]);
    expect(v.phases[0]).toMatchObject({ solved: 13, total: 133 });
  });
  it('opens no pattern by itself, only the one the owner opened', () => {
    expect(view().openPattern).toBeNull();
    expect(view({ asked: 'pointers' }).openPattern).toBe('pointers');
    // Foundations opens in place too now, on its lessons.
    expect(view({ asked: 'foundations' }).openPattern).toBe('foundations');
    expect(view({ asked: 'gone' }).openPattern).toBeNull();
  });
  it('counts Foundations as lessons done and shows only its lessons; a pattern shows only its problems', () => {
    const [f, a] = view().patterns;
    expect(f).toMatchObject({ kind: 'lessons', done: 1, total: 2 });
    expect(f.lessons.map((l) => [l.title, l.done, l.href])).toEqual([
      ['How to use', true, '/dsa/learn/l1'],
      ['Complexity', false, '/dsa/learn/l2'],
    ]);
    expect(a).toMatchObject({ kind: 'problems', done: 9, total: 17 });
    // "Learn: …" is gone: a pattern with problems lists no lessons.
    expect(a.lessons).toEqual([]);
  });
  it('bolds the current pattern and marks a complete one; Start and Mark complete on every real pattern', () => {
    const v = view({ completed: new Set(['pointers']) });
    expect(v.patterns.map((p) => [p.name, p.current, p.complete])).toEqual([
      ['Foundations', false, false],
      ['Arrays & Hashing', true, false],
      ['Two Pointers', false, true],
    ]);
    expect(v.patterns.every((p) => p.workable)).toBe(true);
    expect(
      view({ groups: [{ ...groups[2], workable: false }] }).patterns[0]
        .workable,
    ).toBe(false);
  });
  it('lays a problem out as name, difficulty, Solved and its revision state, never a confidence', () => {
    const [cd, ts] = view().patterns[1].rows;
    // Solved on 1 Dec: revision 1 is on 4 Dec, not completed, so it is due on 6 Dec.
    expect(cd).toEqual({
      id: 'contains-duplicate',
      title: 'contains duplicate',
      level: 'Medium',
      solved: true,
      revision: {
        text: 'R1 · Fri 4 Dec',
        label: 'Revision 1, Fri 4 Dec, due',
        tone: 'due',
      },
      url: 'https://leetcode.com/problems/contains-duplicate/',
      platform: 'LeetCode',
    });
    expect(ts).toMatchObject({ level: 'Easy', solved: false, revision: null });
    expect(JSON.stringify(view().patterns)).not.toMatch(
      /Shaky|Okay|Solid|Not tried|Revise today|Revise again/,
    );
  });
  it('shows the next revision not completed by its date, due once its day comes, and All revised at the end', () => {
    const p = problem('x', solvedOn('2026-11-01'));
    const one = { ...p, ...withStep(p, 1, true) };
    const two = { ...one, ...withStep(one, 2, true) };
    const three = { ...two, ...withStep(two, 3, true) };
    // Before its day the step is calm: the date the owner should remember.
    expect(problemRow(p, '2026-11-02', null).revision).toEqual({
      text: 'R1 · Wed 4 Nov',
      label: 'Revision 1, Wed 4 Nov',
      tone: 'next',
    });
    // On its day and after, not completed, it is due.
    expect(problemRow(p, '2026-11-04', null).revision?.tone).toBe('due');
    // Step 1 completed: step 2 (8 Nov) is next, then due on 6 Dec until completed.
    expect(problemRow(one, '2026-11-05', null).revision).toMatchObject({
      text: 'R2 · Sun 8 Nov',
      tone: 'next',
    });
    expect(problemRow(one, day, null).revision).toMatchObject({
      text: 'R2 · Sun 8 Nov',
      tone: 'due',
    });
    expect(problemRow(two, '2026-11-10', null).revision?.text).toBe(
      'R3 · Sun 15 Nov',
    );
    expect(problemRow(three, day, null).revision).toEqual({
      text: 'All revised',
      label: 'All revised',
      tone: 'done',
    });
    // Attempted before the ladder existed: no date yet, the column is blank.
    expect(
      problemRow({ ...p, revisionStartedOn: null }, day, null).revision,
    ).toBeNull();
    // The platform falls back to words when it is empty.
    expect(problemRow({ ...p, platform: ' ' }, day, null).platform).toBe(
      'the web',
    );
  });
});
