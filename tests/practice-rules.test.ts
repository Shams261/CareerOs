import { describe, expect, it } from 'vitest';
import { revisionIsDue, startLadder } from '@/features/dsa/domain';
import {
  currentStudy,
  curriculumNext,
  dueQueue,
  practiceWorkspace,
  type WorkLesson,
  type WorkProblem,
} from '@/features/dsa/workspace';
import { nextAction } from '@/features/dsa/recommend';
import { revisionQueue, revisionState } from '@/features/roadmap/domain';
import { noticed, type NoticedInput } from '@/features/noticed/domain';
import { weekSuggestions } from '@/features/week/domain';
import { isPracticeLesson } from '@/features/streak/domain';
import { localInstant } from '@/lib/time';
import { DSA_ROADMAP_KEY } from '@/lib/item-href';

/**
 * WI-155 (ADR-038 as the owner rewrote it on 2026-12-06): solved is any attempt, the ladder is
 * the owner's to set, the banner follows the pattern the owner pressed Start on, and one rule
 * for next and due is read everywhere. The first version's cases (a step that slid a day, Revise
 * again, Next from the latest attempt, Revise next) asserted rules the owner replaced.
 */
const ladder = (start: string, over: Record<string, unknown> = {}) => ({
  attemptsCount: 1,
  ...startLadder(start),
  ...over,
});

describe('a reading never has a revision (ADR-038)', () => {
  it('reads a stored date on a reading as no revision, and never queues it', () => {
    const stored = new Date('2026-11-01');
    const reading = {
      id: 'guide',
      status: 'DONE' as const,
      nextRevisionAt: stored,
      practiceRole: 'RESOURCE',
    };
    const lesson = { ...reading, id: 'concept', practiceRole: 'CONCEPT' };
    const plain = { ...reading, id: 'plain', practiceRole: null };
    expect(revisionState(reading, '2026-11-20')).toBe('none');
    expect(revisionState(lesson, '2026-11-20')).toBe('overdue');
    expect(
      revisionQueue([reading, lesson, plain], '2026-11-20').map((i) => i.id),
    ).toEqual(['concept', 'plain']);
  });
});

// The curriculum of the rules below: Foundations (lessons only), Arrays (a lesson, a reading
// and three problems over two phases), Two Pointers (a lesson and two problems).
const topics = [
  { id: 'tP', name: 'Two Pointers' },
  { id: 'tA', name: 'Arrays & Hashing' },
  { id: 'tF', name: 'Foundations' },
];
const problem = (over: Partial<WorkProblem> & { id: string }): WorkProblem => ({
  title: `Problem ${over.id}`,
  topicId: 'tA',
  difficulty: 'EASY',
  phase: 'ESSENTIALS',
  curriculumOrder: 0,
  confidence: 'YELLOW',
  attemptsCount: 0,
  nextRevisionAt: null,
  revisionOutcomes: [],
  ...over,
});
const lesson = (over: Partial<WorkLesson> & { id: string }): WorkLesson => ({
  title: `Lesson ${over.id}`,
  status: 'NOT_STARTED',
  role: 'EXPLANATION',
  topicId: 'tA',
  ordering: 0,
  estimateMinutes: null,
  nextRevisionAt: null,
  ...over,
});
const problems = [
  problem({ id: 'a1', curriculumOrder: 1 }),
  problem({ id: 'a2', curriculumOrder: 2 }),
  problem({ id: 'av', curriculumOrder: 50, phase: 'VARIATIONS' }),
  problem({ id: 'p1', topicId: 'tP', curriculumOrder: 10 }),
  problem({ id: 'p2', topicId: 'tP', curriculumOrder: 11 }),
];
const lessons = [
  lesson({ id: 'guide', topicId: 'tF', role: 'RESOURCE', ordering: 0 }),
  lesson({ id: 'f1', topicId: 'tF', role: 'CONCEPT', ordering: 1 }),
  lesson({ id: 'chapter', topicId: 'tA', role: 'RESOURCE', ordering: 0 }),
  lesson({ id: 'aL', topicId: 'tA', ordering: 1 }),
  lesson({ id: 'pL', topicId: 'tP' }),
];
const tried = (id: string, over: Partial<WorkProblem> = {}) => ({
  attemptsCount: 1,
  ...over,
  id,
});
const withTried = (...rows: { id: string }[]) =>
  problems.map((p) => {
    const t = rows.find((r) => r.id === p.id);
    return t ? { ...p, ...t } : p;
  });
type StudyInput = Parameters<typeof currentStudy>[0];
const study = (over: Partial<StudyInput> = {}) =>
  currentStudy({ problems, topics, lessons, currentTopicId: null, ...over });
const next = (over: Partial<StudyInput> = {}) =>
  curriculumNext({ problems, topics, lessons, currentTopicId: null, ...over });
const allLessonsDone = lessons.map((l) => ({ ...l, status: 'DONE' as const }));

describe('the current study (WI-155)', () => {
  it('gives a new person Foundations, its first lesson that is not a reading', () => {
    expect(study()).toMatchObject({
      label: 'Foundations',
      phase: 'ESSENTIALS',
      kind: 'lessons',
      done: 0,
      total: 2,
      chosen: false,
      next: { kind: 'lesson', id: 'f1', reason: 'Next lesson in Foundations' },
      then: null,
    });
  });
  it('makes the pattern the owner pressed Start on current, with its next problem not tried', () => {
    expect(study({ currentTopicId: 'tP' })).toMatchObject({
      label: 'Two Pointers',
      phase: 'ESSENTIALS',
      kind: 'problems',
      done: 0,
      total: 2,
      chosen: true,
      next: {
        kind: 'problem',
        id: 'p1',
        reason: 'Next untried in Two Pointers',
      },
    });
    // Its lessons are not the banner's: a pattern with problems offers problems.
    expect(study({ currentTopicId: 'tA' })?.next).toMatchObject({ id: 'a1' });
    // Any attempt is solved: the next is the first with none, in curriculum order.
    const some = problems.map((p) =>
      p.id === 'a1' ? { ...p, ...tried('a1', { confidence: 'RED' }) } : p,
    );
    expect(study({ currentTopicId: 'tA', problems: some })).toMatchObject({
      done: 1,
      total: 2,
      next: { id: 'a2' },
    });
  });
  it('skips a pattern marked complete in the default, and a new person still gets Foundations', () => {
    expect(study({ completed: new Set(['tF']) })).toMatchObject({
      label: 'Arrays & Hashing',
      next: { id: 'a1' },
    });
    expect(study({ completed: new Set(['tF', 'tA']) })?.next).toMatchObject({
      id: 'p1',
    });
    // Done lessons count as done: Foundations finished, Arrays is next by order.
    expect(study({ lessons: allLessonsDone })?.label).toBe('Arrays & Hashing');
    // Every pattern's Essentials before any Variations.
    const essentialsDone = problems.map((p) =>
      p.phase === 'ESSENTIALS' ? { ...p, attemptsCount: 1 } : p,
    );
    expect(
      study({ lessons: allLessonsDone, problems: essentialsDone }),
    ).toMatchObject({ phase: 'VARIATIONS', next: { id: 'av' } });
  });
  it('offers the next pattern when the chosen one has nothing left or is marked complete', () => {
    const pointersDone = problems.map((p) =>
      p.topicId === 'tP' ? { ...p, attemptsCount: 1 } : p,
    );
    const s = study({ currentTopicId: 'tP', problems: pointersDone });
    expect(s).toMatchObject({
      label: 'Two Pointers',
      done: 2,
      total: 2,
      chosen: true,
      next: null,
      then: { label: 'Foundations' },
    });
    // Home's and Rumi's next item is then the offered pattern's first.
    expect(
      next({ currentTopicId: 'tP', problems: pointersDone }),
    ).toMatchObject({ id: 'f1' });
    expect(
      study({ currentTopicId: 'tA', completed: new Set(['tA']) }),
    ).toMatchObject({
      chosen: true,
      next: null,
      then: { label: 'Foundations' },
    });
    // Nothing left anywhere: no pattern to offer.
    expect(
      study({
        currentTopicId: 'tP',
        problems: problems.map((p) => ({ ...p, attemptsCount: 1 })),
        lessons: allLessonsDone,
      }),
    ).toMatchObject({ next: null, then: null });
  });
  it('leaves a pattern out with skip, as Rumi’s “a different pattern” does', () => {
    expect(next({ skip: 'tF' })).toMatchObject({ id: 'a1' });
    expect(next({ currentTopicId: 'tA', skip: 'tA' })).toMatchObject({
      id: 'f1',
    });
  });
});

describe('the one recommendation and its reason (ADR-038)', () => {
  const day = '2026-11-04';
  const base = { topics, lessons, currentTopicId: null, day };
  it('offers due revision, the current pattern’s first, then the current study’s next', () => {
    const due = withTried(
      tried('a1', ladder('2026-10-28')), // step 1 on 31 Oct, not completed: still due
      tried('p1', ladder('2026-10-31')), // step 1 on 3 Nov
    );
    expect(nextAction({ ...base, problems: due })).toMatchObject({
      why: 'due',
      reason: 'Revision 1 is due',
    });
    expect(
      nextAction({ ...base, problems: due, currentTopicId: 'tP' }),
    ).toMatchObject({ why: 'due', id: 'p1' });
    // Completed by the owner: nothing is due, and the next item leads.
    const completed = withTried(
      tried('a1', {
        ...ladder('2026-10-30'),
        revisionOutcomes: ['done', '', ''],
      }),
    );
    expect(nextAction({ ...base, problems: completed })).toMatchObject({
      why: 'next',
      id: 'f1',
      reason: 'Next lesson in Foundations',
    });
    expect(
      nextAction({ ...base, problems, currentTopicId: 'tP' }),
    ).toMatchObject({ why: 'next', id: 'p1' });
  });
  it('puts an unfinished session and today’s plan first, with their own lines', () => {
    const block = {
      kind: 'problem' as const,
      id: 'a2',
      title: 'Problem a2',
      blockId: 'b1',
      start: new Date('2026-11-04T14:00:00Z'),
      running: false,
      recorded: 12,
      paused: true,
    };
    expect(nextAction({ ...base, problems, blocks: [block] })).toMatchObject({
      why: 'unfinished',
      reason: 'Paused today after 12 min',
    });
    expect(
      nextAction({
        ...base,
        problems,
        blocks: [{ ...block, recorded: 0, paused: false }],
      }),
    ).toMatchObject({ why: 'planned', reason: 'Planned for today' });
  });
});

describe('one rule for next and due everywhere (ARCH-8, PM-10)', () => {
  it('the bell, the reminder and Practice read the same due queue', () => {
    const day = '2026-11-04';
    const list = [
      problem({ id: 'today', ...ladder('2026-11-01') }),
      problem({ id: 'yesterday', ...ladder('2026-10-31') }),
      problem({ id: 'gone', ...ladder('2026-10-30') }),
      problem({
        id: 'completed',
        ...ladder('2026-10-30', { revisionOutcomes: ['done', '', ''] }),
      }),
      problem({
        id: 'old-missed',
        ...ladder('2026-10-01', {
          revisionOutcomes: ['missed', 'revised', 'missed'],
          nextRevisionAt: null,
        }),
      }),
      problem({
        id: 'legacy',
        attemptsCount: 1,
        nextRevisionAt: new Date('2026-10-01'),
      }),
    ];
    const ws = practiceWorkspace({
      problems: list,
      topics,
      lessons: [],
      day,
      view: 'essentials',
    });
    const queue = dueQueue({ problems: list }, day).problems;
    expect(ws.due.problems).toEqual(queue);
    expect(queue.map((p) => p.id).sort()).toEqual(
      list
        .filter((p) => revisionIsDue(p, day))
        .map((p) => p.id)
        .sort(),
    );
    // A passed step is due until completed; a completed one is not; an old "missed" is due.
    expect(queue.map((p) => p.id).sort()).toEqual([
      'gone',
      'legacy',
      'old-missed',
      'today',
      'yesterday',
    ]);
    expect(revisionIsDue(list[4], day)).toBe(true);
  });
  it('Rumi’s coach links Next outside a pattern, a lesson or a problem', () => {
    const zone = 'America/Toronto';
    const today = '2026-10-27';
    const input = (n: NonNullable<NoticedInput['nextOutside']>[string]) => ({
      now: localInstant(today, '09:00', zone),
      zone,
      studyKinds: ['DSA'],
      sessions: [],
      blocks: [],
      routines: [],
      rounds: [],
      hidden: [],
      attempts: ['2026-10-21', '2026-10-23', '2026-10-25', '2026-10-26'].map(
        (d) => ({
          problemId: 'p1',
          topicId: 't1',
          topic: 'Sliding Window',
          day: d,
          confidence: 'RED' as const,
        }),
      ),
      nextOutside: { t1: n },
    });
    expect(
      noticed(input({ kind: 'lesson', id: 'l9', title: 'Stacks explained' }))[0]
        .action,
    ).toEqual({ label: 'Next topic', href: '/dsa/learn/l9' });
    expect(
      noticed(
        input({ kind: 'problem', id: 'p9', title: 'Valid Parentheses' }),
      )[0].action,
    ).toEqual({ label: 'Next topic', href: '/dsa/p9' });
  });
  it('the Goal page offers Practice’s next action for the DSA curriculum, never the roadmap’s next item', () => {
    const roadmaps = [
      {
        title: 'DSA patterns',
        archivedAt: null,
        key: DSA_ROADMAP_KEY,
        surface: 'PRACTICE',
        next: { id: 'contains-item', title: '217. contains duplicate' },
      },
      {
        title: 'System design',
        archivedAt: null,
        key: null,
        surface: 'ROADMAP',
        next: { id: 'sd1', title: 'Consistent hashing' },
      },
    ];
    const practice = { kind: 'problem' as const, id: 'p3', title: '3Sum' };
    expect(
      weekSuggestions({
        roadmaps,
        practice,
        practiceOn: true,
        dsaKey: DSA_ROADMAP_KEY,
        taken: new Set(),
      }),
    ).toEqual([
      { target: 'problem:p3', title: '3Sum', source: 'Practice' },
      {
        target: 'lesson:sd1',
        title: 'Consistent hashing',
        source: 'System design',
      },
    ]);
    // Already one of the week's goals: not offered again.
    expect(
      weekSuggestions({
        roadmaps,
        practice,
        practiceOn: true,
        dsaKey: DSA_ROADMAP_KEY,
        taken: new Set(['problem:p3']),
      }).map((s) => s.target),
    ).toEqual(['lesson:sd1']);
    // Practice off: the curriculum shown in Practice offers nothing (WI-153).
    expect(
      weekSuggestions({
        roadmaps,
        practice: null,
        practiceOn: false,
        dsaKey: DSA_ROADMAP_KEY,
        taken: new Set(),
      }).map((s) => s.target),
    ).toEqual(['lesson:sd1']);
  });
});

describe('Progress counts DSA lessons only (PM-10)', () => {
  it('a lesson of the DSA curriculum, never an item that mirrors a problem or another roadmap’s item', () => {
    const dsa = { key: DSA_ROADMAP_KEY };
    expect(
      isPracticeLesson({
        dsaProblemId: null,
        practiceRole: 'CONCEPT',
        roadmap: dsa,
      }),
    ).toBe(true);
    expect(
      isPracticeLesson({
        dsaProblemId: null,
        practiceRole: 'RESOURCE',
        roadmap: dsa,
      }),
    ).toBe(true);
    expect(
      isPracticeLesson({
        dsaProblemId: 'p1',
        practiceRole: 'QUESTION',
        roadmap: dsa,
      }),
    ).toBe(false);
    expect(
      isPracticeLesson({
        dsaProblemId: null,
        practiceRole: null,
        roadmap: dsa,
      }),
    ).toBe(false);
    expect(
      isPracticeLesson({
        dsaProblemId: null,
        practiceRole: null,
        roadmap: { key: 'practical-software-engineering' },
      }),
    ).toBe(false);
  });
});
