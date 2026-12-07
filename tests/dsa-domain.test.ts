import { describe, expect, it } from 'vitest';
import {
  attemptInput,
  dueWhere,
  ladderState,
  ownNote,
  problemNoteLine,
  revisionIsDue,
  revisionWord,
  startLadder,
  withStep,
} from '../src/features/dsa/domain';
import { dueQueue } from '../src/features/dsa/workspace';
import { dayKey, localInstant } from '../src/lib/time';
const day = '2026-09-24';
// A revision date set before the ladder existed (no `revisionStartedOn`): due until done.
const problem = (
  id: string,
  confidence: 'RED' | 'YELLOW' | 'GREEN',
  date: string,
  attemptsCount = 1,
) => ({
  id,
  confidence,
  nextRevisionAt: new Date(date),
  attemptsCount,
  revisionOutcomes: [] as string[],
});
describe('DSA revision policy', () => {
  it.each([
    ['NO', 'GREEN', false],
    ['PARTIAL', 'GREEN', false],
    ['YES', 'RED', false],
    ['YES', 'GREEN', true],
    ['YES', 'YELLOW', true],
    ['PARTIAL', 'YELLOW', true],
    ['NO', 'RED', true],
    ['NO', 'YELLOW', true],
    ['PARTIAL', 'RED', true],
  ])('validates %s / %s', (solvedIndependently, confidenceAfter, valid) => {
    expect(
      attemptInput.safeParse({
        problemId: 'p',
        requestId: 'e5f10fdd-603d-4d04-979b-5501908f905a',
        solvedIndependently,
        confidenceAfter,
      }).success,
    ).toBe(valid);
  });
  it('uses Toronto calendar days across UTC midnight and DST', () => {
    expect(dayKey(new Date('2026-09-25T02:00:00Z'), 'America/Toronto')).toBe(
      day,
    );
    const next = startLadder('2026-03-08').nextRevisionAt;
    expect(next!.toISOString().slice(0, 10)).toBe('2026-03-11');
    expect(
      +localInstant('2026-03-09', '00:00', 'America/Toronto') -
        +localInstant('2026-03-08', '00:00', 'America/Toronto'),
    ).toBe(23 * 3600000);
    expect(
      startLadder('2026-11-01').nextRevisionAt!.toISOString().slice(0, 10),
    ).toBe('2026-11-04');
  });
  it('orders overdue by confidence, then today by confidence, oldest first', () => {
    const list = [
      problem('today-red', 'RED', day),
      problem('overdue-green', 'GREEN', '2026-09-20'),
      problem('overdue-yellow', 'YELLOW', '2026-09-21'),
      problem('overdue-red-new', 'RED', '2026-09-23'),
      problem('overdue-red-old', 'RED', '2026-09-22'),
      problem('future', 'RED', '2026-09-25'),
      problem('new', 'RED', '2026-09-01', 0),
    ];
    // WI-155: Practice's one due queue (`dueQueue`) replaced `revisionQueue`; same order.
    expect(dueQueue({ problems: list }, day).problems.map((p) => p.id)).toEqual(
      [
        'overdue-red-old',
        'overdue-red-new',
        'overdue-yellow',
        'overdue-green',
        'today-red',
      ],
    );
    expect(revisionIsDue(list[5], day)).toBe(false);
    expect(revisionIsDue(list[6], day)).toBe(false);
  });
  it('the due queue changes at local midnight, not UTC midnight', () => {
    const list = [problem('p', 'YELLOW', '2026-09-25')];
    const at = (iso: string) =>
      dueQueue({ problems: list }, dayKey(new Date(iso), 'America/Toronto'))
        .problems;
    expect(at('2026-09-25T03:59:59Z')).toHaveLength(0);
    expect(at('2026-09-25T04:00:00Z').map((p) => p.confidence)).toEqual([
      'YELLOW',
    ]);
  });
});

describe('An imported problem’s notes on screen (WI-093)', () => {
  it('keeps the number and the companies, names the list as one word, drops the source', () => {
    expect(
      problemNoteLine(
        'LeetCode 217 · Companies (Prashad): Google, Amazon, Meta · Core list (Arrays & Hashing)',
      ),
    ).toEqual({
      line: 'LeetCode 217 · Companies: Google, Amazon, Meta',
      list: 'core',
    });
    expect(
      problemNoteLine(
        'LeetCode 617 · Companies (Prashad):  · More practice (Trees), from the Prashad list',
      ),
    ).toEqual({ line: 'LeetCode 617', list: 'more' });
    expect(problemNoteLine('LeetCode 110 · Core list (Trees)')).toEqual({
      line: 'LeetCode 110',
      list: 'core',
    });
    expect(problemNoteLine('My own note')).toEqual({
      line: 'My own note',
      list: null,
    });
    expect(problemNoteLine(null)).toEqual({ line: null, list: null });
  });
});

// WI-155 (ADR-038, the owner's brief of 2026-12-06): the ladder became manual. The earlier
// cases here (a step settled as missed past its day and the next, Revise again, a step revised
// by an attempt on its day) asserted the rules the owner replaced; these assert the new ones.
describe('The revision ladder, set by the owner (WI-155)', () => {
  const started = (over: Partial<Parameters<typeof ladderState>[0]> = {}) => ({
    attemptsCount: 1,
    ...startLadder('2026-10-31'),
    ...over,
  });
  it('fixes three days 3, 7 and 14 after the first solve, none completed', () => {
    const p = started();
    expect(p.revisionOutcomes).toEqual(['', '', '']);
    expect(p.nextRevisionAt!.toISOString().slice(0, 10)).toBe('2026-11-03');
    const l = ladderState(p, '2026-10-31');
    expect(l.state).toBe('open');
    expect(l.steps.map((s) => s.day)).toEqual([
      '2026-11-03',
      '2026-11-07',
      '2026-11-14',
    ]);
    expect(l.steps.map((s) => s.done)).toEqual([false, false, false]);
    expect(l.dueStep).toBeNull();
    // The first step's day, calm before it comes.
    expect(revisionWord(l)).toEqual({
      text: 'R1 · Tue 3 Nov',
      label: 'Revision 1, Tue 3 Nov',
      tone: 'next',
    });
  });
  it('marks any step Completed or Not completed, in any order, and back again', () => {
    const p = started();
    const two = { ...p, ...withStep(p, 2, true) };
    expect(two.revisionOutcomes).toEqual(['', 'done', '']);
    expect(two.revisionStage).toBe(1);
    // The earliest step not completed keeps the index on what is due.
    expect(two.nextRevisionAt!.toISOString().slice(0, 10)).toBe('2026-11-03');
    const one = { ...two, ...withStep(two, 1, true) };
    expect(one.nextRevisionAt!.toISOString().slice(0, 10)).toBe('2026-11-14');
    // Steps 1 and 2 completed: the next is step 3's day.
    expect(revisionWord(ladderState(one, '2026-11-05'))).toMatchObject({
      text: 'R3 · Sat 14 Nov',
      tone: 'next',
    });
    const all = { ...one, ...withStep(one, 3, true) };
    expect(all.nextRevisionAt).toBeNull();
    expect(ladderState(all, '2026-12-01').state).toBe('finished');
    expect(revisionWord(ladderState(all, '2026-12-01'))).toMatchObject({
      text: 'All revised',
      tone: 'done',
    });
    // Reversible: Not completed again.
    const back = { ...all, ...withStep(all, 1, false) };
    expect(back.revisionOutcomes).toEqual(['', 'done', 'done']);
    expect(back.revisionStage).toBe(2);
    expect(back.nextRevisionAt!.toISOString().slice(0, 10)).toBe('2026-11-03');
    expect(() => withStep({ ...p, revisionStartedOn: null }, 1, true)).toThrow(
      'Revision dates start when you solve it.',
    );
    expect(() => withStep(p, 4, true)).toThrow('Choose revision 1, 2 or 3.');
  });
  it('is due when its day is today or gone and it is not completed, with no slide and no miss', () => {
    const p = started();
    expect(revisionIsDue(p, '2026-11-02')).toBe(false);
    expect(revisionIsDue(p, '2026-11-03')).toBe(true);
    // A passed day stays Not completed and due, weeks later; nothing settles it.
    for (const day of ['2026-11-04', '2026-11-05', '2026-11-20', '2027-01-01'])
      expect(revisionIsDue(p, day)).toBe(true);
    const l = ladderState(p, '2026-11-20');
    expect(l.dueStep).toBe(1);
    expect(l.steps.map((s) => s.due)).toEqual([true, true, true]);
    expect(revisionWord(l)).toEqual({
      text: 'R1 · Tue 3 Nov',
      label: 'Revision 1, Tue 3 Nov, due',
      tone: 'due',
    });
    // Completed, it is no longer due; the next step is due on its own day only.
    const one = { ...p, ...withStep(p, 1, true) };
    expect(revisionIsDue(one, '2026-11-06')).toBe(false);
    expect(revisionIsDue(one, '2026-11-07')).toBe(true);
    expect(ladderState(one, '2026-11-07').dueStep).toBe(2);
  });
  it('reads outcomes from before WI-155: revised is completed, missed is not', () => {
    const old = started({
      revisionOutcomes: ['revised', 'missed'],
      // The stored next day was the third step's under the old rule.
      nextRevisionAt: new Date('2026-11-14'),
    });
    const l = ladderState(old, '2026-11-10');
    expect(l.steps.map((s) => s.done)).toEqual([true, false, false]);
    expect(l.dueStep).toBe(2);
    expect(revisionIsDue(old, '2026-11-10')).toBe(true);
    // The database filter still finds it, by its "missed".
    expect(dueWhere('2026-11-10').OR).toContainEqual({
      revisionOutcomes: { has: 'missed' },
    });
    // A write rewrites only that row's own outcomes, in the new words.
    expect(withStep(old, 2, true).revisionOutcomes).toEqual([
      'done',
      'done',
      '',
    ]);
  });
  it('a problem attempted before the ladder, or never, has no steps', () => {
    expect(
      ladderState(
        {
          attemptsCount: 2,
          nextRevisionAt: null,
          revisionStartedOn: null,
          revisionOutcomes: [],
        },
        '2026-11-01',
      ).state,
    ).toBe('none');
    expect(
      ladderState(
        {
          attemptsCount: 0,
          nextRevisionAt: null,
          revisionStartedOn: null,
          revisionOutcomes: [],
        },
        '2026-11-01',
      ).state,
    ).toBe('unattempted');
  });
});

describe('What I learned (WI-155)', () => {
  it('starts empty over the import’s own line and keeps the owner’s words', () => {
    expect(
      ownNote(
        'LeetCode 217 · Companies (Prashad): Google, Amazon · Core list (Arrays & Hashing)',
      ),
    ).toBe('');
    expect(ownNote('LeetCode 110 · Core list (Trees)')).toBe('');
    expect(ownNote(null)).toBe('');
    expect(ownNote('Use a set; sort is O(n log n).')).toBe(
      'Use a set; sort is O(n log n).',
    );
    expect(ownNote('LeetCode 1 · my own words')).toBe(
      'LeetCode 1 · my own words',
    );
  });
});
