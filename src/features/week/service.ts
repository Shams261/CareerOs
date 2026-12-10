import 'server-only';
import { z } from 'zod';
import type { Prisma } from '@/generated/prisma/client';
import { locked, type ScheduleUser } from '@/server/lock';
import { UserError } from '@/lib/action-error';
import { dayKey } from '@/lib/time';
import { weekOf } from '@/lib/day';
import {
  MAX_WEEK_GOALS,
  attemptFulfils,
  goalChangeRefused,
  goalKind,
  goalWeek,
  goalProgress,
  inWeek,
  inWeekDays,
  isWeekStart,
  linkedGoalInput,
  ownGoalInput,
  weekOver,
  type GoalChange,
} from './domain';
import { carryTo } from './close';
import { shownTitle } from '@/lib/item-href';

type Tx = Prisma.TransactionClient;
const date = (d: string) => new Date(d);

/**
 * This week's goals, written (WI-152, ADR-036). One table holds them all: the goals chosen on
 * Goal or Today and what the Weekly Review calls priorities are the same rows, so a goal can
 * never be kept twice. Every write runs under the owner lock and looks its ids up under the
 * owner's id. A goal's completion is recorded when the work that fulfils it is recorded, and
 * is not cleared by a later change to that work: reopening a topic leaves the earlier week as
 * it was.
 */

const WITH_WEEK = {
  review: { select: { weekStart: true } },
} satisfies Prisma.WeekGoalInclude;
type Row = Prisma.WeekGoalGetPayload<{ include: typeof WITH_WEEK }>;
/** The week a row is for. */
const weekOfRow = goalWeek;

async function owned(tx: Tx, userId: string, id: string): Promise<Row> {
  const g = await tx.weekGoal.findFirst({
    where: { id, userId },
    include: WITH_WEEK,
  });
  if (!g) throw new Error('Goal not found in your workspace.');
  return g;
}
function mustWeek(g: Row) {
  const week = weekOfRow(g);
  if (!week) throw new Error('This goal has no week.');
  return week;
}
/**
 * A finished goal is a fixed fact (WI-156): the change is refused, in the owner's words, when
 * `goalChangeRefused` says so. Read under the owner lock, from the row just read.
 */
function mustChange(g: Row, change: GoalChange, user: ScheduleUser, now: Date) {
  const today = dayKey(now, user.timezone);
  const week = weekOfRow(g);
  const refused = goalChangeRefused(g, change, {
    over: !!week && weekOver(week, today),
    today,
    zone: user.timezone,
  });
  if (refused) throw new UserError(refused);
}
async function checkRoom(tx: Tx, userId: string, week: string) {
  const rows = await tx.weekGoal.findMany({
    where: inWeek(userId, week),
    select: { listed: true },
  });
  return {
    count: rows.length,
    full: rows.filter((r) => r.listed).length >= MAX_WEEK_GOALS,
  };
}
const FULL = `Keep it to ${MAX_WEEK_GOALS} goals a week; remove one first.`;

function weekAndDay(
  input: { weekStart?: string; day?: string },
  today: string,
) {
  const week = input.weekStart ?? weekOf(input.day ?? today);
  if (!isWeekStart(week)) throw new UserError('A week starts on Monday.');
  if (input.day && !inWeekDays(week, input.day))
    throw new UserError('Choose a day in that week.');
  return week;
}

/** The owner's own goal: a title is enough. */
export async function addOwnGoal(
  user: ScheduleUser,
  raw: unknown,
  now = new Date(),
) {
  return locked(user.id, (tx) => addOwnGoalIn(tx, user, raw, now));
}
export async function addOwnGoalIn(
  tx: Tx,
  user: ScheduleUser,
  raw: unknown,
  now = new Date(),
) {
  const input = ownGoalInput.parse(raw);
  const week = weekAndDay(input, dayKey(now, user.timezone));
  if (
    input.goalId &&
    !(await tx.goal.findFirst({
      where: { id: input.goalId, userId: user.id },
    }))
  )
    throw new Error('Choose a target from your workspace.');
  const room = await checkRoom(tx, user.id, week);
  if (input.listed && room.full) throw new UserError(FULL);
  return tx.weekGoal.create({
    data: {
      userId: user.id,
      weekStart: date(week),
      title: input.title,
      category: input.category ?? null,
      goalId: input.goalId ?? null,
      target: input.target ?? null,
      targetUnit: input.target ? (input.targetUnit ?? null) : null,
      durationMinutes: input.durationMinutes ?? null,
      day: input.day ? date(input.day) : null,
      listed: input.listed,
      ordering: room.count,
    },
  });
}

/**
 * A goal for a Practice problem or a roadmap item. A roadmap item that stands for a problem
 * is stored as that problem, so the same work is never two goals; one goal a week for each.
 */
export async function addLinkedGoal(
  user: ScheduleUser,
  raw: unknown,
  now = new Date(),
  /**
   * `answer` (WI-158, the item's Add to this week): a second press is answered, not refused;
   * the goal already there is returned with `already`.
   */
  repeat: 'refuse' | 'answer' = 'refuse',
) {
  const input = linkedGoalInput.parse(raw);
  const week = weekAndDay(input, dayKey(now, user.timezone));
  return locked(user.id, async (tx) => {
    let [kind, id] = input.target.split(':');
    let title = '';
    if (kind === 'lesson') {
      const item = await tx.roadmapItem.findFirst({
        where: { id, userId: user.id },
        select: { id: true, title: true, status: true, dsaProblemId: true },
      });
      if (!item) throw new Error('Lesson not found in your workspace.');
      if (item.dsaProblemId) [kind, id] = ['problem', item.dsaProblemId];
      else if (item.status === 'DONE')
        throw new UserError(
          'That topic is already done. Reopen it to study it again.',
        );
      // The goal is named as the screen names the item (WI-159, X): no code prefix.
      else title = shownTitle(item.title);
    }
    if (kind === 'problem') {
      const problem = await tx.dsaProblem.findFirst({
        where: { id, userId: user.id },
        select: { id: true, title: true },
      });
      if (!problem) throw new Error('Problem not found in your workspace.');
      title = problem.title;
    }
    const link =
      kind === 'problem'
        ? { dsaProblemId: id, roadmapItemId: null }
        : { dsaProblemId: null, roadmapItemId: id };
    const same = await tx.weekGoal.findFirst({
      where: {
        AND: [
          inWeek(user.id, week),
          kind === 'problem' ? { dsaProblemId: id } : { roadmapItemId: id },
        ],
      },
    });
    if (same && repeat === 'answer') return { ...same, already: true };
    if (same) throw new UserError('That is already one of this week’s goals.');
    const room = await checkRoom(tx, user.id, week);
    // As Goal's add box (2026-12-05; WI-159 for an item): when the week's seven are chosen, a
    // goal for a day is still taken, as that day's alone (not listed).
    if (room.full && !input.day) throw new UserError(FULL);
    const created = await tx.weekGoal.create({
      data: {
        userId: user.id,
        weekStart: date(week),
        title: title.slice(0, 160),
        ...link,
        independent: kind === 'problem' && input.independent,
        day: input.day ? date(input.day) : null,
        listed: !room.full,
        ordering: room.count,
      },
    });
    return { ...created, already: false };
  });
}

async function renumber(tx: Tx, userId: string, week: string) {
  const items = await tx.weekGoal.findMany({
    where: inWeek(userId, week),
    orderBy: [{ ordering: 'asc' }, { createdAt: 'asc' }],
    select: { id: true, ordering: true },
  });
  for (const [i, g] of items.entries())
    if (g.ordering !== i)
      await tx.weekGoal.update({ where: { id: g.id }, data: { ordering: i } });
  return items;
}

/** Swaps a goal with its neighbour; ordering stays a dense 0..n-1 sequence. */
export async function moveWeekGoal(
  user: ScheduleUser,
  id: string,
  direction: 'up' | 'down',
) {
  return locked(user.id, async (tx) => {
    const g = await owned(tx, user.id, id);
    const items = await renumber(tx, user.id, mustWeek(g));
    const i = items.findIndex((x) => x.id === id);
    const j = direction === 'up' ? i - 1 : i + 1;
    if (j < 0 || j >= items.length) return;
    await tx.weekGoal.update({
      where: { id: items[i].id },
      data: { ordering: j },
    });
    await tx.weekGoal.update({
      where: { id: items[j].id },
      data: { ordering: i },
    });
  });
}

/**
 * The owner's own goal, ticked or unticked by hand. A goal for a problem or a roadmap item
 * follows what is recorded there and is not ticked. Neither on a week that ended or a goal
 * carried or dropped, and Not done only on the day it was finished (WI-156).
 */
export async function setWeekGoalDone(
  user: ScheduleUser,
  id: string,
  done: boolean,
  now = new Date(),
) {
  return locked(user.id, async (tx) => {
    const g = await owned(tx, user.id, id);
    if (goalKind(g) !== 'own')
      throw new UserError(
        'This goal follows its problem or topic. Record it there.',
      );
    if (!!g.completedAt === done) return g;
    mustChange(g, done ? 'done' : 'undo', user, now);
    return tx.weekGoal.update({
      where: { id },
      data: { completedAt: done ? now : null },
    });
  });
}

/**
 * Removes a goal nobody has logged work on and nobody finished (WI-156): the week's count and
 * the streak's days never lose recorded work.
 */
export async function removeWeekGoal(
  user: ScheduleUser,
  id: string,
  now = new Date(),
) {
  return locked(user.id, (tx) => removeWeekGoalIn(tx, user, id, now));
}
/** `removeWeekGoal` inside the caller's owner lock (WI-162: the Undo of a goal Rumi added). */
export async function removeWeekGoalIn(
  tx: Tx,
  user: ScheduleUser,
  id: string,
  now: Date,
) {
  {
    const g = await owned(tx, user.id, id);
    const week = mustWeek(g);
    mustChange(g, 'remove', user, now);
    if (await tx.weekGoalEntry.count({ where: { weekGoalId: id } }))
      throw new UserError(
        'Work is logged on this goal, so it stays. Mark it done, or drop it when the week ends.',
      );
    // Its planned times go with it (2026-12-05: "Removed" left the goal on its day and on
    // Home as a row with no actions). A time with a session recorded on it is kept: actual
    // time is never thrown away by removing a plan. The row stays as "Deleted", as when one
    // goal of a day is deleted, so a calendar sync takes its event away.
    const planned = await tx.timeBlock.findMany({
      where: {
        weekGoalId: id,
        dailyPlan: { userId: user.id },
        status: 'PLANNED',
        sessions: { none: {} },
      },
      select: { id: true },
    });
    for (const b of planned) {
      await tx.timeBlock.update({
        where: { id: b.id },
        data: { status: 'CANCELLED', skipReason: 'Deleted', completedAt: null },
      });
      await tx.notificationLog.updateMany({
        where: {
          userId: user.id,
          readAt: null,
          type: { in: ['UPCOMING_BLOCK', 'OVERDUE_TASK'] },
          dedupeKey: { contains: `:${b.id}:` },
        },
        data: { readAt: new Date() },
      });
    }
    await tx.weekGoal.delete({ where: { id } });
    await renumber(tx, user.id, week);
    return { ...g, week };
  }
}

type GoalWork = {
  goalId: string;
  count: number;
  /** The submission's own id: a second press of it writes nothing. */
  requestId: string;
  day?: string;
};

/**
 * Units done on a counted goal ("2 of 5 questions"), on the day they were done. Appended, never
 * edited: the day's work stays recorded when the rest moves to another day. A second press of
 * the same submission writes nothing. The goal is complete when its units are.
 */
export async function logGoalWorkIn(
  tx: Tx,
  user: ScheduleUser,
  input: GoalWork,
  now = new Date(),
) {
  const g = await owned(tx, user.id, input.goalId);
  const sum = async () =>
    (
      await tx.weekGoalEntry.aggregate({
        where: { weekGoalId: g.id },
        _sum: { count: true },
      })
    )._sum.count ?? 0;
  const prior = await tx.weekGoalEntry.findUnique({
    where: {
      userId_requestId: { userId: user.id, requestId: input.requestId },
    },
  });
  if (prior)
    return { added: 0, progress: goalProgress(g, await sum())!, goal: g };
  if (goalKind(g) !== 'own' || !g.target)
    throw new UserError('This goal is not counted. Mark it done instead.');
  // A week that ended, or a goal carried or dropped, keeps what it recorded (WI-156).
  mustChange(g, 'done', user, now);
  const today = dayKey(now, user.timezone);
  const day = input.day ?? today;
  if (day > today) throw new UserError('Work cannot be logged ahead of time.');
  if (!inWeekDays(mustWeek(g), day))
    throw new UserError(
      'That day is outside the goal’s week. Carry the goal to this week first.',
    );
  const before = goalProgress(g, await sum())!;
  if (!before.left) throw new UserError('This goal is already done.');
  const added = Math.min(input.count, before.left);
  await tx.weekGoalEntry.create({
    data: {
      userId: user.id,
      weekGoalId: g.id,
      day: date(day),
      count: added,
      requestId: input.requestId,
    },
  });
  const progress = goalProgress(g, await sum())!;
  const goal =
    !progress.left && !g.completedAt
      ? await tx.weekGoal.update({
          where: { id: g.id },
          data: { completedAt: now },
          include: WITH_WEEK,
        })
      : g;
  return { added, progress, goal };
}

/**
 * Puts an open goal on a day of its week while it has no time (`day` empty: any day). A day
 * after its week carries it there instead, see `settleGoalIn`.
 */
export async function pinGoalDay(
  user: ScheduleUser,
  raw: unknown,
  now = new Date(),
) {
  const input = z
    .object({
      goalId: z.string().min(1),
      day: z.preprocess((v) => (v == null ? '' : v), z.string()),
    })
    .parse(raw);
  return locked(user.id, (tx) =>
    pinGoalDayIn(tx, user, input.goalId, input.day, now),
  );
}
export async function pinGoalDayIn(
  tx: Tx,
  user: ScheduleUser,
  goalId: string,
  day: string,
  now = new Date(),
) {
  const g = await owned(tx, user.id, goalId);
  if (g.completedAt) throw new UserError('This goal is already done.');
  if (!day)
    return tx.weekGoal.update({ where: { id: g.id }, data: { day: null } });
  z.iso.date().parse(day);
  const week = mustWeek(g);
  if (day < week) throw new UserError('That day is before the goal’s week.');
  if (inWeekDays(week, day))
    return tx.weekGoal.update({
      where: { id: g.id },
      data: { day: date(day) },
    });
  // Past Sunday: the rest of the goal continues in that day's week.
  return settleGoalIn(tx, user, g.id, 'carry', now, day);
}

/**
 * The week's end for a goal nobody finished. Drop leaves it as it was. Carry continues it in
 * a later week as a new row that starts with what was already done; the earlier week keeps its
 * own row and count, so its recorded outcome never changes.
 */
export async function settleGoal(
  user: ScheduleUser,
  id: string,
  decision: 'carry' | 'drop',
  now = new Date(),
) {
  return locked(user.id, (tx) => settleGoalIn(tx, user, id, decision, now));
}
async function settleGoalIn(
  tx: Tx,
  user: ScheduleUser,
  id: string,
  decision: 'carry' | 'drop',
  now = new Date(),
  day?: string,
) {
  const g = await owned(tx, user.id, id);
  const week = mustWeek(g);
  if (g.completedAt) return g;
  if (decision === 'drop')
    return g.settledAt
      ? g
      : tx.weekGoal.update({ where: { id }, data: { settledAt: now } });
  // A day past Sunday names its week; otherwise this week, or next week from the goal's own
  // Sunday evening, when Close the week carries it (WI-157).
  const to = day ? weekOf(day) : carryTo(week, now, user.timezone);
  if (!to || to <= week)
    throw new UserError('This goal’s week is not over yet. It stays here.');
  const already = await tx.weekGoal.findUnique({
    where: { carriedFromId: g.id },
  });
  if (already) return already;
  const pin = day ? date(day) : null;
  // The same problem or topic may already be a goal of that week: then nothing is added.
  const kind = goalKind(g);
  const same =
    kind === 'own'
      ? null
      : await tx.weekGoal.findFirst({
          where: {
            AND: [
              inWeek(user.id, to),
              kind === 'problem'
                ? { dsaProblemId: g.dsaProblemId }
                : { roadmapItemId: g.roadmapItemId },
            ],
          },
        });
  if (same) {
    await tx.weekGoal.update({ where: { id }, data: { settledAt: now } });
    return same;
  }
  const room = await checkRoom(tx, user.id, to);
  if (g.listed && room.full) throw new UserError(FULL);
  const logged =
    (
      await tx.weekGoalEntry.aggregate({
        where: { weekGoalId: g.id },
        _sum: { count: true },
      })
    )._sum.count ?? 0;
  const made = await tx.weekGoal.create({
    data: {
      userId: user.id,
      weekStart: date(to),
      title: g.title,
      category: g.category,
      goalId: g.goalId,
      target: g.target,
      targetUnit: g.targetUnit,
      startCount: goalProgress(g, logged)?.done ?? 0,
      durationMinutes: g.durationMinutes,
      dsaProblemId: g.dsaProblemId,
      roadmapItemId: g.roadmapItemId,
      independent: g.independent,
      listed: g.listed,
      day: pin,
      ordering: room.count,
      carriedFromId: g.id,
    },
  });
  await tx.weekGoal.update({ where: { id }, data: { settledAt: now } });
  return made;
}

/** Carry or Drop for every goal of a past week that is still open. */
export async function settleWeek(
  user: ScheduleUser,
  weekStart: string,
  decision: 'carry' | 'drop',
  now = new Date(),
) {
  if (!isWeekStart(weekStart)) throw new UserError('A week starts on Monday.');
  return locked(user.id, async (tx) => {
    const open = await tx.weekGoal.findMany({
      where: {
        AND: [
          inWeek(user.id, weekStart),
          { listed: true, completedAt: null, settledAt: null },
        ],
      },
      orderBy: { ordering: 'asc' },
      select: { id: true },
    });
    for (const g of open) await settleGoalIn(tx, user, g.id, decision, now);
    return open.length;
  });
}

/* Fulfilment, called from the write that records the work, inside its transaction. */

const thisWeek = (user: ScheduleUser, now: Date) =>
  weekOf(dayKey(now, user.timezone));

/**
 * An attempt was recorded on a problem: this week's goal for it is fulfilled when the attempt
 * meets the goal ("Practise": any attempt; "Solve independently": solved on the owner's own).
 */
export async function fulfilFromAttemptIn(
  tx: Tx,
  user: ScheduleUser,
  problemId: string,
  solved: 'YES' | 'PARTIAL' | 'NO',
  now: Date,
) {
  const open = await tx.weekGoal.findMany({
    where: {
      AND: [
        inWeek(user.id, thisWeek(user, now)),
        { dsaProblemId: problemId, completedAt: null, settledAt: null },
      ],
    },
    select: { id: true, independent: true },
  });
  const met = open.filter((g) => attemptFulfils(g.independent, solved));
  if (met.length)
    await tx.weekGoal.updateMany({
      where: { id: { in: met.map((g) => g.id) } },
      data: { completedAt: now },
    });
  return met.length;
}

/**
 * A roadmap item was marked done: this week's goal for it is fulfilled. The ids of the goals
 * it finished, so an Undo of that Done can reopen them (WI-158, ARCH-12).
 */
export async function fulfilFromItemIn(
  tx: Tx,
  user: ScheduleUser,
  itemId: string,
  now: Date,
) {
  const open = await tx.weekGoal.findMany({
    where: {
      AND: [
        inWeek(user.id, thisWeek(user, now)),
        { roadmapItemId: itemId, completedAt: null, settledAt: null },
      ],
    },
    select: { id: true },
  });
  if (!open.length) return [];
  const ids = open.map((g) => g.id);
  await tx.weekGoal.updateMany({
    where: { id: { in: ids } },
    data: { completedAt: now },
  });
  return ids;
}

/**
 * The Done on a roadmap item was undone (WI-158, ARCH-12): the goals that Done finished open
 * again, by the WI-156 rule only (the day they were finished, a week still on, never carried
 * or dropped); a goal the rule keeps done stays done. Only goals of this item, under the owner.
 */
export async function reopenFromItemIn(
  tx: Tx,
  user: ScheduleUser,
  itemId: string,
  goalIds: string[],
  now: Date,
) {
  if (!goalIds.length) return 0;
  const goals = await tx.weekGoal.findMany({
    where: {
      id: { in: goalIds },
      userId: user.id,
      roadmapItemId: itemId,
      completedAt: { not: null },
    },
    include: WITH_WEEK,
  });
  const today = dayKey(now, user.timezone);
  const open = goals.filter((g) => {
    const week = weekOfRow(g);
    return !goalChangeRefused(g, 'undo', {
      over: !!week && weekOver(week, today),
      today,
      zone: user.timezone,
    });
  });
  if (!open.length) return 0;
  await tx.weekGoal.updateMany({
    where: { id: { in: open.map((g) => g.id) } },
    data: { completedAt: null },
  });
  return open.length;
}

/**
 * An occurrence of the owner's own goal was completed. A goal with no count is done with it;
 * a counted goal is done when its units are (see `logGoalWorkIn`). A time moved past Sunday
 * still names the row it was carried from, so the carry is followed to its own week's row.
 * Nothing is finished in a week that ended or on a goal carried or dropped (WI-156): the
 * completed time stays recorded, the goal's week stays as it was.
 */
export async function fulfilFromBlockIn(
  tx: Tx,
  user: ScheduleUser,
  weekGoalId: string,
  now: Date,
) {
  const read = (id: string) =>
    tx.weekGoal.findFirst({
      where: { id, userId: user.id },
      include: { ...WITH_WEEK, carriedTo: { select: { id: true } } },
    });
  let g = await read(weekGoalId);
  for (let hops = 0; g?.settledAt && g.carriedTo && hops < 12; hops++)
    g = await read(g.carriedTo.id);
  if (!g || goalKind(g) !== 'own' || g.target || g.completedAt) return 0;
  const today = dayKey(now, user.timezone);
  const week = weekOfRow(g);
  if (
    goalChangeRefused(g, 'done', {
      over: !!week && weekOver(week, today),
      today,
      zone: user.timezone,
    })
  )
    return 0;
  await tx.weekGoal.update({ where: { id: g.id }, data: { completedAt: now } });
  return 1;
}

/**
 * The occurrence that completed an uncounted goal was reset to planned: the goal reopens, but
 * only on the day it was finished, in a week still on, and never once carried or dropped
 * (WI-156); otherwise the reset is refused and both stay as they were.
 */
export async function reopenFromBlockIn(
  tx: Tx,
  user: ScheduleUser,
  weekGoalId: string,
  blockId: string,
  now: Date,
) {
  const other = await tx.timeBlock.count({
    where: { weekGoalId, status: 'COMPLETED', id: { not: blockId } },
  });
  if (other) return 0;
  const g = await tx.weekGoal.findFirst({
    where: { id: weekGoalId, userId: user.id },
    include: WITH_WEEK,
  });
  if (!g || goalKind(g) !== 'own' || g.target || !g.completedAt) return 0;
  mustChange(g, 'undo', user, now);
  await tx.weekGoal.update({
    where: { id: g.id },
    data: { completedAt: null },
  });
  return 1;
}
