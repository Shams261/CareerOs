import { describe, expect, it } from 'vitest';
import {
  LESSONS,
  PATTERNS,
  PHASES,
  PROBLEMS,
  SUPPLEMENTS,
  isDsaCurriculum,
  leetcodeSlug,
  lessonOrder,
  patternLabel,
} from '../src/features/dsa/manifest';
import {
  blockers,
  reconcileItems,
  reconcileProblems,
  type ProblemIn,
} from '../src/features/dsa/reconcile';
import {
  chooseView,
  currentStudy,
  practiceWorkspace,
  type WorkLesson,
  type WorkProblem,
} from '../src/features/dsa/workspace';
import { inPractice, itemHref } from '../src/lib/item-href';

const url = (slug: string) => `https://leetcode.com/problems/${slug}/`;
const baseline = (): ProblemIn[] =>
  PROBLEMS.map(([slug, number, , pattern], i) => ({
    id: `p${i}`,
    title: slug,
    problemUrl: url(slug),
    notes: `LeetCode ${number} · Core list`,
    topic: pattern,
    phase: null,
  }));

describe('the Practice manifest (WI-147)', () => {
  it('assigns each of the 219 baseline problems to exactly one phase: 133, 44 and 42', () => {
    const count = (phase: string) =>
      PROBLEMS.filter((p) => p[2] === phase).length;
    expect(PROBLEMS).toHaveLength(219);
    expect(PHASES.map(count)).toEqual([133, 44, 42]);
    // No problem is listed twice: the slug is the identity.
    expect(new Set(PROBLEMS.map((p) => p[0])).size).toBe(219);
    // The number is the one the source records, kept so a stored note can be checked against
    // it. The source repeats two numbers (746 and 778, each on two different problems); they
    // are recorded as known exceptions, never used as an identity.
    const numbers = new Map<number, string[]>();
    for (const p of PROBLEMS)
      numbers.set(p[1], [...(numbers.get(p[1]) ?? []), p[0]]);
    expect([...numbers].filter(([, slugs]) => slugs.length > 1)).toEqual([
      [746, ['min-cost-climbing-stairs', 'prefix-and-suffix-search']],
      [778, ['reorganize-string', 'swim-in-rising-water']],
    ]);
  });
  it('names the complete Advanced inventory, in curriculum order', () => {
    const advanced = PROBLEMS.filter((p) => p[2] === 'ADVANCED').map(
      (p) => p[0],
    );
    expect(advanced).toHaveLength(42);
    expect(advanced).toMatchInlineSnapshot(`
      [
        "first-missing-positive",
        "convert-1d-array-into-2d-array",
        "substring-with-concatenation-of-all-words",
        "sliding-window-median",
        "smallest-range-covering-elements-from-k-lists",
        "maximum-frequency-stack",
        "count-of-range-sum",
        "kth-smallest-element-in-a-sorted-matrix",
        "find-smallest-letter-greater-than-target",
        "peak-index-in-a-mountain-array",
        "reverse-nodes-in-k-group",
        "remove-duplicates-from-sorted-list",
        "remove-linked-list-elements",
        "odd-even-linked-list",
        "binary-tree-vertical-order-traversal",
        "binary-tree-level-order-traversal-ii",
        "minimum-depth-of-binary-tree",
        "merge-two-binary-trees",
        "average-of-levels-in-binary-tree",
        "maximum-width-of-binary-tree",
        "path-sum-ii",
        "binary-tree-paths",
        "concatenated-words",
        "prefix-and-suffix-search",
        "index-pairs-of-a-string",
        "design-search-autocomplete-system",
        "rearrange-string-k-distance-apart",
        "sort-characters-by-frequency",
        "employee-free-time",
        "minimum-interval-to-include-each-query",
        "sudoku-solver",
        "factor-combinations",
        "generalized-abbreviation",
        "word-squares",
        "partition-to-k-equal-sum-subsets",
        "letter-case-permutation",
        "reconstruct-itinerary",
        "swim-in-rising-water",
        "number-of-longest-increasing-subsequence",
        "count-unique-characters-of-all-substrings-of-a-given-string",
        "longest-increasing-path-in-a-matrix",
        "burst-balloons",
      ]
    `);
  });
  it('files every problem under a pattern of the one taxonomy', () => {
    const topics = new Set(PATTERNS.map((p) => p.topic));
    expect(PROBLEMS.filter((p) => !topics.has(p[3]))).toEqual([]);
    expect(new Set(PATTERNS.map((p) => p.topic)).size).toBe(PATTERNS.length);
    // The named decisions of the taxonomy.
    const of = (slug: string) => PROBLEMS.find((p) => p[0] === slug)!;
    expect(of('linked-list-cycle')[3]).toBe('Linked List');
    expect(of('linked-list-cycle')[4]).toContain('Fast/Slow Pointers');
    expect(of('merge-intervals')[3]).toBe('Intervals');
    expect(of('unique-paths')[3]).toBe('2-D Dynamic Programming');
    expect(of('unique-paths')[4]).toContain('Grid DP');
    expect(of('longest-palindromic-substring')[3]).toBe('Expand Around Center');
    // Shared topics are never renamed: the label is the screen's word only.
    expect(patternLabel('Trees')).toBe('Trees & BST');
    expect(patternLabel('Greedy & Intervals')).toBe('Greedy');
    expect(patternLabel("The owner's own topic")).toBe("The owner's own topic");
  });
  it('gives every lesson a role and a pattern, the supplements included', () => {
    const topics = new Set(PATTERNS.map((p) => p.topic));
    expect(LESSONS.size).toBe(47 + SUPPLEMENTS.length);
    for (const [, l] of LESSONS) expect(topics.has(l.topic)).toBe(true);
    for (const s of SUPPLEMENTS)
      expect(LESSONS.get(s.slug)?.role).toBe('CONCEPT');
    expect(lessonOrder('dsa-how-to-use', 99)).toBeLessThan(
      lessonOrder('toolkit-numbers-and-bits', 0),
    );
    expect(lessonOrder(null, 3)).toBe(1003);
  });
  it('reads a LeetCode identity from a link and nothing from any other link', () => {
    expect(leetcodeSlug('https://leetcode.com/problems/Two-Sum/')).toBe(
      'two-sum',
    );
    expect(leetcodeSlug('http://www.leetcode.com/problems/two-sum')).toBe(
      'two-sum',
    );
    expect(leetcodeSlug('https://example.com/problems/two-sum/')).toBeNull();
    expect(leetcodeSlug('')).toBeNull();
  });
  it('recognises the DSA curriculum by its content, never by its title', () => {
    const items = [...LESSONS.keys()].slice(0, 12).map((slug) => ({ slug }));
    expect(isDsaCurriculum({ sections: [{ items }] })).toBe(true);
    expect(
      isDsaCurriculum({ sections: [{ items: [{ slug: 'caching' }] }] }),
    ).toBe(false);
  });
});

describe('reconciling a workspace with the manifest', () => {
  it('matches the whole baseline by verified identity with nothing left over', () => {
    const r = reconcileProblems(baseline());
    expect(r.baseline).toMatchObject({
      expected: 219,
      matched: 219,
      ESSENTIALS: 133,
      VARIATIONS: 44,
      ADVANCED: 42,
      missing: [],
    });
    expect(r.flagged).toEqual([]);
    expect(r.rows.every((x) => x.action === 'classify')).toBe(true);
    expect(blockers(r, null)).toEqual([]);
  });
  it('never classifies a custom problem, and flags a look-alike title instead of guessing', () => {
    const r = reconcileProblems([
      {
        id: 'c1',
        title: 'My own graph puzzle',
        problemUrl: 'https://example.com/puzzle',
        topic: 'Graphs',
        phase: null,
      },
      {
        id: 'c2',
        title: 'Two Sum',
        problemUrl: 'https://www.hackerrank.com/two-sum',
        topic: 'Arrays & Hashing',
        phase: null,
      },
    ]);
    expect(r.rows.map((x) => [x.match, x.action, x.proposedPhase])).toEqual([
      ['custom', 'none', null],
      ['title-only', 'none', 'ESSENTIALS'],
    ]);
    expect(r.custom).toBe(1);
    // The title-only row is a blocker until the owner resolves it by hand: choosing its phase
    // on the problem says it is their own.
    expect(blockers(r, null)).toHaveLength(1);
    const resolved = reconcileProblems([
      {
        id: 'c2',
        title: 'Two Sum',
        problemUrl: 'https://www.hackerrank.com/two-sum',
        topic: 'Arrays & Hashing',
        phase: 'VARIATIONS',
      },
    ]);
    expect(resolved.rows[0]).toMatchObject({ match: 'custom', action: 'none' });
    expect(blockers(resolved, null)).toEqual([]);
  });
  it('flags a duplicate identity and a number that disagrees, and applies neither', () => {
    const r = reconcileProblems([
      {
        id: 'a',
        title: 'Two Sum',
        problemUrl: url('two-sum'),
        topic: 'Arrays & Hashing',
        phase: null,
      },
      {
        id: 'b',
        title: 'Two Sum again',
        problemUrl: 'http://leetcode.com/problems/two-sum',
        topic: 'Arrays & Hashing',
        phase: null,
      },
      {
        id: 'c',
        title: '3Sum',
        problemUrl: url('3sum'),
        notes: 'LeetCode 999',
        topic: 'Two Pointers',
        phase: null,
      },
    ]);
    expect(r.rows.map((x) => x.match)).toEqual([
      'duplicate',
      'duplicate',
      'ambiguous',
    ]);
    expect(r.rows.every((x) => x.action === 'none')).toBe(true);
    expect(blockers(r, null)).toHaveLength(3);
  });
  it('keeps a phase the owner chose and reports a baseline problem that is gone', () => {
    const rows = baseline().slice(1);
    rows[0] = { ...rows[0], phase: 'ADVANCED' };
    const r = reconcileProblems(rows);
    expect(r.rows[0].action).toBe('keep');
    expect(r.baseline.missing).toEqual([PROBLEMS[0][0]]);
    // A missing baseline problem is the owner's delete, not a blocker.
    expect(blockers(r, null)).toEqual([]);
  });
  it('gives every legacy item a role and a destination, and blocks on an unknown one', () => {
    const r = reconcileItems([
      {
        id: 'i1',
        slug: 'pattern-two-pointers',
        title: 'Two Pointers',
        section: 'Two Pointers',
        kind: 'CONCEPT',
        problem: null,
        topic: null,
        role: null,
      },
      {
        id: 'i2',
        slug: 'core-1',
        title: '1. Two Sum',
        section: 'Arrays & Hashing',
        kind: 'QUESTION',
        problem: 'p1',
        topic: null,
        role: null,
      },
      {
        id: 'i3',
        slug: null,
        title: 'My own note on heaps',
        section: 'Heap / Priority Queue',
        kind: 'CONCEPT',
        problem: null,
        topic: null,
        role: null,
      },
      {
        id: 'i4',
        slug: 'something-new',
        title: 'An item no manifest lists',
        section: 'A section nobody knows',
        kind: 'CONCEPT',
        problem: null,
        topic: null,
        role: null,
      },
    ]);
    expect(r.rows.map((x) => [x.role, x.destination, x.source])).toEqual([
      ['EXPLANATION', 'pattern:Two Pointers', 'manifest'],
      ['QUESTION', 'problem:p1', 'question'],
      ['CONCEPT', 'pattern:Heap / Priority Queue', 'owner-added'],
      [null, null, 'unknown'],
    ]);
    expect(blockers(reconcileProblems([]), r)).toHaveLength(1);
  });
});

describe('where a roadmap item opens', () => {
  const item = {
    id: 'i1',
    roadmapId: 'r1',
    section: 'Two Pointers & more',
    practiceRole: 'EXPLANATION',
    dsaProblemId: null,
    roadmap: { key: 'dsa-patterns', surface: 'PRACTICE' },
  };
  it('a lesson and a question reference open in Practice while the curriculum is shown there', () => {
    expect(itemHref(item)).toBe('/dsa/learn/i1');
    expect(
      itemHref({ ...item, dsaProblemId: 'p9', practiceRole: 'QUESTION' }),
    ).toBe('/dsa/p9?from=i1');
  });
  it('after a rollback, and for every other roadmap, the roadmap week as before', () => {
    const week = '/roadmap/r1?section=Two%20Pointers%20%26%20more#item-i1';
    expect(
      itemHref({
        ...item,
        roadmap: { key: 'dsa-patterns', surface: 'ROADMAP' },
      }),
    ).toBe(week);
    // A title or a role alone is not enough: the key and the surface decide.
    expect(
      itemHref({ ...item, roadmap: { key: null, surface: 'PRACTICE' } }),
    ).toBe(week);
    expect(inPractice({ ...item, practiceRole: null })).toBe(false);
    expect(itemHref({ ...item, roadmap: null }, 'revision')).toBe(
      '/roadmap/r1?section=Two%20Pointers%20%26%20more&show=revision#item-i1',
    );
  });
});

describe('the Practice view model', () => {
  const topics = [
    { id: 'tF', name: 'Foundations' },
    { id: 'tA', name: 'Arrays & Hashing' },
    { id: 'tT', name: 'Two Pointers' },
    { id: 'tX', name: "The owner's own" },
  ];
  const day = '2026-12-01';
  const problem = (
    over: Partial<WorkProblem> & { id: string },
  ): WorkProblem => ({
    title: over.id,
    topicId: 'tA',
    difficulty: 'EASY',
    phase: 'ESSENTIALS',
    curriculumOrder: 0,
    confidence: 'RED',
    attemptsCount: 0,
    nextRevisionAt: null,
    revisionOutcomes: [],
    ...over,
  });
  const lesson = (over: Partial<WorkLesson> & { id: string }): WorkLesson => ({
    title: over.id,
    status: 'NOT_STARTED',
    role: 'EXPLANATION',
    topicId: 'tA',
    ordering: 0,
    estimateMinutes: null,
    nextRevisionAt: null,
    ...over,
  });
  const problems = [
    problem({
      id: 'e1',
      curriculumOrder: 1,
      attemptsCount: 2,
      confidence: 'GREEN',
      revisionOutcomes: ['missed', 'missed', 'missed'],
    }),
    problem({ id: 'e2', curriculumOrder: 2, difficulty: 'HARD' }),
    problem({ id: 'e3', curriculumOrder: 3, topicId: 'tT' }),
    problem({ id: 'v1', phase: 'VARIATIONS', curriculumOrder: 4 }),
    problem({
      id: 'a1',
      phase: 'ADVANCED',
      curriculumOrder: 5,
      attemptsCount: 1,
      confidence: 'YELLOW',
      nextRevisionAt: new Date(day),
    }),
    problem({ id: 'c1', phase: null, curriculumOrder: null, topicId: 'tX' }),
  ];
  const lessons = [
    lesson({ id: 'f1', topicId: 'tF', role: 'CONCEPT' }),
    lesson({ id: 'l1', status: 'DONE', nextRevisionAt: new Date(day) }),
    lesson({ id: 'l2', ordering: 1 }),
  ];
  const view = (over: Partial<Parameters<typeof practiceWorkspace>[0]> = {}) =>
    practiceWorkspace({
      problems,
      topics,
      lessons,
      day,
      view: 'essentials',
      ...over,
    });

  it('an explicit phase in the address wins, then the remembered one, then Essentials', () => {
    expect(chooseView('advanced', 'variations', true)).toBe('advanced');
    expect(chooseView(undefined, 'variations', true)).toBe('variations');
    expect(chooseView('toString', 'nope', true)).toBe('essentials');
    // A workspace with nothing classified has one list.
    expect(chooseView('advanced', 'variations', false)).toBe('all');
  });
  // WI-155 (ADR-038): solved is any attempt, so the count is the attempted problems.
  it('counts X of Y solved (any attempt) over the whole phase, whatever the filters', () => {
    const plain = view();
    expect(plain.phases.ESSENTIALS).toMatchObject({
      total: 3,
      solved: 1,
      lessons: 3,
      lessonsDone: 1,
    });
    expect(plain.phases.ADVANCED).toMatchObject({ total: 1, solved: 1 });
    const filtered = view({ q: 'e2', status: 'unattempted', level: 'HARD' });
    expect(filtered.shown).toBe(1);
    // A filter narrows the rows and never the progress.
    expect(filtered.phases).toEqual(plain.phases);
    expect(filtered.totals).toEqual(plain.totals);
    // Find a problem's filter (WI-155): solved, whatever its revisions.
    expect(view({ status: 'solved' }).groups[0].rows.map((p) => p.id)).toEqual([
      'e1',
    ]);
  });
  it('lists a pattern as Learn then Practice, and hides a pattern with neither', () => {
    const w = view();
    expect(w.groups.map((g) => g.label)).toEqual([
      'Foundations',
      'Arrays & Hashing',
      'Two Pointers',
    ]);
    expect(w.groups[1].learn.map((l) => l.id)).toEqual(['l1', 'l2']);
    expect(w.groups[1].rows.map((p) => p.id)).toEqual(['e1', 'e2']);
    expect(w.groups[1]).toMatchObject({ total: 2, solved: 1 });
    // A later phase links back to the same lessons; it never lists a copy of them.
    const v = view({ view: 'variations' });
    expect(v.groups).toHaveLength(1);
    expect(v.groups[0].learn).toEqual([]);
    expect(v.groups[0].fundamentals).toMatchObject({
      topicId: 'tA',
      view: 'essentials',
      done: 1,
      total: 2,
    });
  });
  it('keeps what is due today reachable from every phase', () => {
    for (const v of ['essentials', 'variations', 'advanced', 'all'] as const) {
      const w = view({ view: v, q: 'nothing matches this' });
      expect(w.due.problems.map((p) => p.id)).toEqual(['a1']);
      expect(w.due.lessons.map((l) => l.id)).toEqual(['l1']);
    }
  });
  // WI-155 (ADR-038) changed this on purpose: the ladder is the owner's, so a step whose day
  // has passed is never settled as missed; it stays due until the owner completes it.
  it('lists a ladder step whose day has passed as due until the owner completes it', () => {
    // Step 1 of a ladder started on 26 Nov was due on 29 Nov and is not completed.
    const lapsed = problem({
      id: 'lapsed',
      attemptsCount: 1,
      revisionStartedOn: new Date('2026-11-26'),
      nextRevisionAt: new Date('2026-11-29'),
    });
    // A revision date set before the ladder existed stays due until it is done.
    const legacy = problem({
      id: 'legacy',
      attemptsCount: 1,
      nextRevisionAt: new Date('2026-11-29'),
    });
    const today = problem({
      id: 'today',
      attemptsCount: 1,
      revisionStartedOn: new Date('2026-11-28'),
      nextRevisionAt: new Date(day),
    });
    const completed = problem({
      id: 'completed',
      attemptsCount: 1,
      revisionStartedOn: new Date('2026-11-26'),
      revisionOutcomes: ['done', '', ''],
      nextRevisionAt: new Date('2026-12-03'),
    });
    const w = view({ problems: [lapsed, legacy, today, completed] });
    expect(w.due.problems.map((p) => p.id).sort()).toEqual([
      'lapsed',
      'legacy',
      'today',
    ]);
  });
  // WI-155 (ADR-038): the next action left the workspace for the current study.
  it('names the current study: Foundations first, then the next problem not tried', () => {
    const study = (over: Partial<Parameters<typeof currentStudy>[0]> = {}) =>
      currentStudy({
        problems,
        topics,
        lessons,
        currentTopicId: null,
        ...over,
      });
    expect(study()).toMatchObject({
      label: 'Foundations',
      kind: 'lessons',
      next: { kind: 'lesson', id: 'f1' },
    });
    const done = lessons.map((l) => ({ ...l, status: 'DONE' as const }));
    expect(study({ lessons: done })?.next).toMatchObject({
      kind: 'problem',
      id: 'e2',
    });
    // The pattern the owner pressed Start on leads while it has something left.
    expect(study({ currentTopicId: 'tT', lessons: done })?.next).toMatchObject({
      id: 'e3',
    });
  });
  it('lists an unclassified problem only under All problems, as Needs classification', () => {
    expect(view().needsClassification).toEqual([]);
    expect(
      view()
        .groups.flatMap((g) => g.rows)
        .some((p) => p.id === 'c1'),
    ).toBe(false);
    const all = view({ view: 'all' });
    expect(all.needsClassification.map((p) => p.id)).toEqual(['c1']);
    expect(all.totals.unclassified).toBe(1);
    // It is in no phase's denominator.
    expect(
      all.phases.ESSENTIALS.total +
        all.phases.VARIATIONS.total +
        all.phases.ADVANCED.total,
    ).toBe(5);
  });
  it('searches the open phase, or the whole bank when the owner asks', () => {
    expect(view({ q: 'a1' }).shown).toBe(0);
    const wide = view({ q: 'a1', scope: 'all' });
    expect(wide.whole).toBe(true);
    expect(wide.groups.flatMap((g) => g.rows).map((p) => p.id)).toEqual(['a1']);
  });
});
