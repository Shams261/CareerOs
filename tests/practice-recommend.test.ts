import { describe, expect, it } from 'vitest';
import {
  recommend,
  relevantDue,
  type DayBlock,
  type PracticeTarget,
} from '@/features/dsa/recommend';
import {
  chooseView,
  practiceWorkspace,
  recalls,
  viewOfTarget,
} from '@/features/dsa/workspace';

/**
 * WI-152: Practice makes one recommendation, in a fixed order. WI-155 renamed the rung from
 * `reason` to `why`: `reason` is now the line of plain English that says why (ADR-038). An unfinished session comes
 * before what is planned today, that before recall that is due, and that before the next
 * lesson or problem. Guides are never recalled, and the page opens on the phase of the work.
 */
const problem = (id: string): PracticeTarget => ({
  kind: 'problem',
  id,
  title: `Problem ${id}`,
});
const lesson = (id: string): PracticeTarget => ({
  kind: 'lesson',
  id,
  title: `Lesson ${id}`,
});
const block = (
  t: PracticeTarget,
  hour: number,
  over: Partial<DayBlock> = {},
): DayBlock => ({
  ...t,
  blockId: `b-${t.id}`,
  start: new Date(Date.UTC(2026, 11, 4, hour)),
  running: false,
  recorded: 0,
  paused: false,
  ...over,
});

describe('the Practice recommendation (WI-152)', () => {
  const due = [problem('due')];
  const next = lesson('next');

  it('puts a running session first, then a paused one, before anything planned', () => {
    const planned = block(problem('planned'), 9);
    const paused = block(problem('paused'), 11, { recorded: 12, paused: true });
    const running = block(lesson('running'), 15, { running: true });
    expect(
      recommend({ blocks: [planned, paused, running], untimed: [], due, next }),
    ).toMatchObject({
      why: 'unfinished',
      id: 'running',
      running: true,
      blockId: 'b-running',
    });
    expect(
      recommend({ blocks: [planned, paused], untimed: [], due, next }),
    ).toMatchObject({ why: 'unfinished', id: 'paused', recorded: 12 });
  });

  it('a session paused under a minute is still paused: Resume, never "Planned today · Start" (WI-154)', () => {
    // The audit paused at once: no whole minute recorded, and Practice offered Start.
    const paused = block(problem('paused'), 9, { recorded: 0, paused: true });
    const later = block(problem('later'), 11);
    expect(
      recommend({ blocks: [paused, later], untimed: [], due, next }),
    ).toMatchObject({
      why: 'unfinished',
      id: 'paused',
      blockId: 'b-paused',
      running: false,
      paused: true,
      recorded: 0,
    });
    // Before it was paused, the same goal is only planned.
    expect(
      recommend({
        blocks: [block(problem('paused'), 9)],
        untimed: [],
        due,
        next,
      }),
    ).toMatchObject({ why: 'planned', paused: false });
  });

  it('then offers what is planned for today: the earliest goal, then one without a time', () => {
    const first = block(problem('first'), 9);
    const later = block(problem('later'), 17);
    expect(
      recommend({
        blocks: [first, later],
        untimed: [lesson('any')],
        due,
        next,
      }),
    ).toMatchObject({ why: 'planned', id: 'first', blockId: 'b-first' });
    expect(
      recommend({ blocks: [], untimed: [lesson('any')], due, next }),
    ).toMatchObject({
      why: 'planned',
      id: 'any',
      kind: 'lesson',
      blockId: null,
      start: null,
    });
  });

  it('then recall that is due, then the next lesson or problem, then nothing', () => {
    expect(recommend({ blocks: [], untimed: [], due, next })).toMatchObject({
      why: 'due',
      id: 'due',
    });
    expect(recommend({ blocks: [], untimed: [], due: [], next })).toMatchObject(
      {
        why: 'next',
        id: 'next',
      },
    );
    expect(
      recommend({ blocks: [], untimed: [], due: [], next: null }),
    ).toBeNull();
  });

  it('offers the working pattern’s recall first, keeping each list’s own order', () => {
    const order = relevantDue(
      {
        problems: [
          { id: 'p1', title: 'P1', topicId: 'other' },
          { id: 'p2', title: 'P2', topicId: 'mine' },
        ],
        lessons: [
          { id: 'l1', title: 'L1', topicId: 'mine' },
          { id: 'l2', title: 'L2', topicId: null },
        ],
      },
      'mine',
    );
    expect(order.map((t) => t.id)).toEqual(['p2', 'l1', 'p1', 'l2']);
    expect(
      relevantDue(
        { problems: [{ id: 'p1', title: 'P1', topicId: 'x' }], lessons: [] },
        null,
      ).map((t) => t.id),
    ).toEqual(['p1']);
  });
});

describe('guides and the open phase (WI-152)', () => {
  const topics = [{ id: 't-arrays', name: 'Arrays & Hashing' }];
  const past = new Date('2026-12-01');
  const base = {
    status: 'DONE' as const,
    topicId: 't-arrays',
    ordering: 1,
    estimateMinutes: null,
    nextRevisionAt: past,
  };
  const ws = practiceWorkspace({
    problems: [],
    topics,
    lessons: [
      {
        ...base,
        id: 'guide',
        title: 'How to use this roadmap',
        role: 'RESOURCE',
      },
      {
        ...base,
        id: 'explain',
        title: 'Arrays explained',
        role: 'EXPLANATION',
      },
    ],
    day: '2026-12-04',
    view: 'essentials',
  });

  it('never recalls an orientation or reference guide; a lesson of any other role comes back', () => {
    expect(recalls('RESOURCE')).toBe(false);
    for (const role of ['CONCEPT', 'EXPLANATION', 'EXERCISE', 'REVISION'])
      expect(recalls(role)).toBe(true);
    expect(ws.due.lessons.map((l) => l.id)).toEqual(['explain']);
    expect(ws.groups[0].due).toBe(1);
  });

  it('opens the phase the recommended work is in, unless the address names one', () => {
    const bank = {
      problems: [
        { id: 'adv', phase: 'ADVANCED' as const },
        { id: 'own', phase: null },
      ],
      lessons: [{ id: 'explain', topicId: 't-arrays' }],
      topics,
    };
    expect(viewOfTarget({ kind: 'problem', id: 'adv' }, bank)).toBe('advanced');
    // A problem with no phase is listed under All problems only.
    expect(viewOfTarget({ kind: 'problem', id: 'own' }, bank)).toBe('all');
    expect(viewOfTarget({ kind: 'lesson', id: 'explain' }, bank)).toBe(
      'essentials',
    );
    expect(viewOfTarget({ kind: 'problem', id: 'gone' }, bank)).toBeNull();
    expect(viewOfTarget(null, bank)).toBeNull();
    expect(chooseView(undefined, 'advanced', true)).toBe('advanced');
    expect(chooseView('variations', 'advanced', true)).toBe('variations');
    expect(chooseView(undefined, null, true)).toBe('essentials');
  });
});
