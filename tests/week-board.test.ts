import { describe, expect, it } from 'vitest';
import { weekBoard, type BoardGoal } from '@/features/week/board';

/**
 * The Goal page's one list (2026-12-05). Three independent audits found the same defect: the
 * week's list and the day list disagreed (a timed goal twice, an untimed one missing from its
 * day). Each goal is now listed once, under its day.
 */
const days = [
  '2026-11-30',
  '2026-12-01',
  '2026-12-02',
  '2026-12-03',
  '2026-12-04',
  '2026-12-05',
  '2026-12-06',
];
const today = '2026-12-05';
const at = (day: string, time: string) => new Date(`${day}T${time}:00-05:00`);
const goal = (id: string, over: Partial<BoardGoal> = {}): BoardGoal => ({
  id,
  done: false,
  day: null,
  occurrences: [],
  ...over,
});
const occ = (
  blockId: string,
  day: string,
  time: string,
  status = 'PLANNED',
) => ({
  blockId,
  day,
  start: at(day, time),
  status,
});
const shape = (
  b: ReturnType<
    typeof weekBoard<BoardGoal, { id: string; day: string; start: Date }>
  >,
) =>
  b.groups.map((g) => [
    g.kind === 'today' || g.kind === 'day' ? g.day : g.kind,
    g.rows.map((r) => (r.type === 'goal' ? r.goal.id : `block:${r.block.id}`)),
  ]);

describe('the Goal page’s one list', () => {
  it('lists each goal once: under its day with or without a time, else Any day, else Done', () => {
    const board = weekBoard({
      goals: [
        goal('timed', { occurrences: [occ('b1', today, '21:00')] }),
        goal('untimed-today', { day: today }),
        goal('sunday', { day: '2026-12-06' }),
        goal('free'),
        goal('finished', { done: true, day: today }),
      ],
      blocks: [
        { id: 'b1', day: today, start: at(today, '21:00') },
        { id: 'routine', day: today, start: at(today, '07:00') },
      ],
      days,
      today,
    });
    expect(shape(board)).toEqual([
      // Today: rows with a time in time order, then the goal for any time today. The timed
      // goal's own block is not listed a second time.
      [today, ['block:routine', 'timed', 'untimed-today']],
      ['2026-12-06', ['sunday']],
      ['any', ['free']],
      ['done', ['finished']],
    ]);
    const timed = board.groups[0].rows[1];
    expect(timed).toMatchObject({ type: 'goal', blockId: 'b1' });
  });

  it('keeps an unfinished goal in view when its day or its time has passed', () => {
    const board = weekBoard({
      goals: [
        goal('thursday', { day: '2026-12-03' }),
        goal('missed-time', {
          occurrences: [occ('b2', '2026-12-04', '18:00')],
        }),
        // A session behind it, the goal still open, no day of its own: any day.
        goal('worked', {
          occurrences: [occ('b3', '2026-12-04', '09:00', 'COMPLETED')],
        }),
      ],
      blocks: [
        { id: 'b2', day: '2026-12-04', start: at('2026-12-04', '18:00') },
        { id: 'b3', day: '2026-12-04', start: at('2026-12-04', '09:00') },
      ],
      days,
      today,
    });
    expect(shape(board)).toEqual([
      [today, []],
      ['any', ['thursday', 'missed-time', 'worked']],
    ]);
    expect(board.groups[1].rows.map((r) => r.type === 'goal' && r.was)).toEqual(
      ['2026-12-03', '2026-12-04', null],
    );
    // The days already past keep their record, in time order.
    // (WI-183: those that were done apart from those that were not.)
    expect([...board.completed, ...board.missed].map((b) => b.id)).toEqual([
      'b3',
      'b2',
    ]);
  });

  it('shows today even when empty, later days only when something is on them', () => {
    expect(shape(weekBoard({ goals: [], blocks: [], days, today }))).toEqual([
      [today, []],
    ]);
    // A week still to come has no today: only the days with something on them.
    const next = days.map(
      (d) => `2026-12-${String(Number(d.slice(8)) + 7).padStart(2, '0')}`,
    );
    void next;
    const later = [
      '2026-12-07',
      '2026-12-08',
      '2026-12-09',
      '2026-12-10',
      '2026-12-11',
      '2026-12-12',
      '2026-12-13',
    ];
    expect(
      shape(
        weekBoard({
          goals: [goal('a', { day: '2026-12-09' }), goal('b')],
          blocks: [],
          days: later,
          today,
        }),
      ),
    ).toEqual([
      ['2026-12-09', ['a']],
      ['any', ['b']],
    ]);
    // A week that is over: nothing has a day left; what was not finished is under Any day.
    const over = weekBoard({
      goals: [goal('left', { day: '2026-11-25' }), goal('ok', { done: true })],
      blocks: [],
      days: [
        '2026-11-23',
        '2026-11-24',
        '2026-11-25',
        '2026-11-26',
        '2026-11-27',
        '2026-11-28',
        '2026-11-29',
      ],
      today,
    });
    expect(shape(over)).toEqual([
      ['any', ['left']],
      ['done', ['ok']],
    ]);
  });

  it('splits the earlier days into done and not done, and lists a finished goal once (WI-183)', () => {
    const board = weekBoard({
      goals: [
        // Finished: Monday's time was missed, Tuesday's done.
        goal('finished', {
          done: true,
          occurrences: [
            occ('f1', '2026-11-30', '09:00'),
            occ('f2', '2026-12-01', '09:00', 'COMPLETED'),
          ],
        }),
        // A routine still open: one earlier day done, one not.
        goal('routine', {
          routine: true,
          occurrences: [
            occ('r1', '2026-11-30', '07:00', 'COMPLETED'),
            occ('r2', '2026-12-01', '07:00'),
          ],
        }),
      ],
      blocks: [
        {
          id: 'f1',
          day: '2026-11-30',
          start: at('2026-11-30', '09:00'),
          status: 'PLANNED',
        },
        {
          id: 'f2',
          day: '2026-12-01',
          start: at('2026-12-01', '09:00'),
          status: 'COMPLETED',
        },
        {
          id: 'r1',
          day: '2026-11-30',
          start: at('2026-11-30', '07:00'),
          status: 'COMPLETED',
        },
        {
          id: 'r2',
          day: '2026-12-01',
          start: at('2026-12-01', '07:00'),
          status: 'PLANNED',
        },
      ],
      days,
      today,
    });
    expect(board.completed.map((b) => b.id)).toEqual(['r1']);
    expect(board.missed.map((b) => b.id)).toEqual(['f1', 'r2']);
    expect(board.groups.at(-1)).toMatchObject({ kind: 'done' });
  });
});
