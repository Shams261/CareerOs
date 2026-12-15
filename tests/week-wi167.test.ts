import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { launcherState, nextAfter } from '@/features/schedule/launcher';
import type { BlockLike } from '@/features/schedule/row';
import { untimedGoals } from '@/features/week/day-goals';
import type { WeekGoalView } from '@/features/week/page-data';

/**
 * WI-167, the rest of the final audit on the week, Home and Goal, as pure rules: the goal that
 * is on now leads Home over a paused one and is never skipped as "Next" (T1-7), a goal is
 * counted on its own day (T1-16), and Home's rows keep the round Rumi button's room on a
 * phone (T1-14). The writes are in tests/week-wi167-database.test.ts.
 */
const at = (time: string, day = '2026-12-11') =>
  new Date(`${day}T${time}:00-05:00`);
let n = 0;
const block = (over: Partial<BlockLike> = {}): BlockLike => ({
  id: `b${++n}`,
  title: 'Goal',
  category: 'OTHER',
  status: 'PLANNED',
  plannedStart: at('09:00'),
  plannedEnd: at('10:00'),
  interviewRoundId: null,
  sessions: [],
  ...over,
});

describe('the goal on now leads Home (T1-7)', () => {
  // A ran 23:25 to 00:25 and was paused at 23:37; B is 23:45 to 00:15; C starts at 23:55.
  const paused = block({
    title: 'Send 5 applications',
    plannedStart: at('23:25'),
    plannedEnd: at('00:25', '2026-12-12'),
    sessions: [{ id: 's1', startedAt: at('23:25'), endedAt: at('23:37') }],
  });
  const onNow = block({
    title: 'Midnight crossing',
    plannedStart: at('23:45'),
    plannedEnd: at('00:15', '2026-12-12'),
  });
  const later = block({
    title: 'Shopify final',
    plannedStart: at('23:55'),
    plannedEnd: at('00:30', '2026-12-12'),
  });
  const now = at('23:46');

  it('puts the goal that is on now at the top, not the paused one', () => {
    const s = launcherState([paused, onNow, later], null, now);
    expect(s).toMatchObject({ kind: 'current', block: { id: onNow.id } });
    // Its "Next" is the goal that starts next; the paused one keeps Resume on its row.
    expect(s.kind === 'current' && s.next?.id).toBe(later.id);
  });

  it('leaves the paused goal at the top when nothing else is on', () => {
    const s = launcherState([paused, later], null, at('23:50'));
    expect(s).toMatchObject({ kind: 'current', block: { id: paused.id } });
    expect(s.kind === 'current' && s.next?.id).toBe(later.id);
  });

  it('never skips a goal already on for a later one as "Next"', () => {
    // In a session on A, B is on now: B is next, not C.
    expect(nextAfter([paused, onNow, later], paused.id, now)?.id).toBe(
      onNow.id,
    );
    // Two goals on now, neither paused: the later-starting one is next.
    const s = launcherState(
      [later, block({ ...onNow, id: 'b-on' }), paused],
      null,
      at('23:56'),
    );
    expect(s).toMatchObject({ kind: 'current', block: { id: 'b-on' } });
    expect(s.kind === 'current' && s.next?.id).toBe(later.id);
    // A paused goal is never "Next", and a goal over or done is never next.
    expect(
      nextAfter(
        [
          paused,
          block({ plannedStart: at('22:00'), plannedEnd: at('23:00') }),
          block({ status: 'COMPLETED', plannedStart: at('23:58') }),
        ],
        null,
        now,
      ),
    ).toBeNull();
  });
});

describe('a goal belongs to its own day’s count (T1-16)', () => {
  const zone = 'America/Toronto';
  const goal = (over: Partial<WeekGoalView> = {}): WeekGoalView => ({
    id: 'g1',
    title: 'Midnight crossing',
    kind: 'own',
    big: null,
    routine: false,
    movedFrom: null,
    target: null,
    href: null,
    source: 'Your own',
    category: null,
    listed: true,
    day: null,
    durationMinutes: 30,
    progress: null,
    unit: null,
    loggedToday: 0,
    lastLogged: null,
    done: true,
    // Finished at 00:05 on Saturday.
    completedAt: at('00:05', '2026-12-12'),
    settledAt: null,
    carried: false,
    ordering: 0,
    occurrences: [],
    ...over,
  });
  const fridayTime = {
    blockId: 'b-fri',
    day: '2026-12-11',
    start: at('23:45'),
    end: at('00:15', '2026-12-12'),
    status: 'COMPLETED',
  };
  const ids = (g: WeekGoalView) =>
    untimedGoals([g], '2026-12-12', zone, true).map((x) => x.id);

  it('leaves a Friday goal finished past midnight out of Saturday', () => {
    expect(ids(goal({ occurrences: [fridayTime] }))).toEqual([]);
  });

  it('still shows a goal finished today with no time on another day', () => {
    expect(ids(goal())).toEqual(['g1']);
    // A time of another day that was not what finished it keeps it today's.
    expect(
      ids(goal({ occurrences: [{ ...fridayTime, status: 'PLANNED' }] })),
    ).toEqual(['g1']);
  });

  it('keeps a counted goal whose last units were logged today on today', () => {
    expect(
      ids(
        goal({
          occurrences: [fridayTime],
          loggedToday: 2,
          progress: { done: 5, target: 5, left: 0 },
        }),
      ),
    ).toEqual(['g1']);
  });
});

describe('Home’s rows keep the Rumi button’s room on a phone (T1-14)', () => {
  it('insets the day’s rows by the button’s width while it is in the right corner', () => {
    const agenda = readFileSync(
      join(process.cwd(), 'src/features/today/agenda.tsx'),
      'utf8',
    );
    expect(agenda).toContain(
      'phone:[[data-ui~=shell]:has([data-rumi=button][data-side=right])_&]:pr-[60px]',
    );
  });
});
