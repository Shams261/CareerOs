import 'server-only';
import { z } from 'zod';
import type { Prisma } from '@/generated/prisma/client';
import { locked, type ScheduleUser } from '@/server/lock';
import { UserError } from '@/lib/action-error';
import { dayKey } from '@/lib/time';
import { shiftDay, weekOf } from '@/lib/day';
import { db } from '@/server/db';
import {
  attemptFulfils,
  freeBigPlace,
  movesLater,
  MOVED_ONCE,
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
/**
 * Where a new goal goes in its week's order. A week has no limit since WI-178 (the owner's
 * decision of 2026-12-14): every goal on a day is one of the week's goals, however many.
 */
async function checkRoom(tx: Tx, userId: string, week: string) {
  return { count: await tx.weekGoal.count({ where: inWeek(userId, week) }) };
}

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
      // Every goal is one of the week's since WI-178; the column stays for older rows.
      listed: true,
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
    const created = await tx.weekGoal.create({
      data: {
        userId: user.id,
        weekStart: date(week),
        title: title.slice(0, 160),
        ...link,
        independent: kind === 'problem' && input.independent,
        day: input.day ? date(input.day) : null,
        listed: true,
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
    // A goal in session is paused first, as Move asks (WI-182 walk-through: Remove left the
    // session running on a row with Done open, and Undo made the goal twice).
    if (
      await tx.actualSession.count({
        where: {
          userId: user.id,
          endedAt: null,
          task: {
            OR: [
              { weekGoalId: id },
              ...(g.dsaProblemId ? [{ dsaProblemId: g.dsaProblemId }] : []),
              ...(g.roadmapItemId ? [{ roadmapItemId: g.roadmapItemId }] : []),
            ],
          },
        },
      })
    )
      throw new UserError(
        'Pause the running session before removing the goal.',
      );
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
    // What an Undo needs to put it back as it was (WI-167, the final audit's T1-9).
    const undo: RemovedGoal = {
      id: g.id,
      weekStart: week,
      title: g.title,
      category: g.category,
      goalId: g.goalId,
      target: g.target,
      targetUnit: g.targetUnit,
      startCount: g.startCount,
      durationMinutes: g.durationMinutes,
      dsaProblemId: g.dsaProblemId,
      roadmapItemId: g.roadmapItemId,
      independent: g.independent,
      listed: g.listed,
      day: g.day ? g.day.toISOString().slice(0, 10) : null,
      ordering: g.ordering,
      carriedFromId: g.carriedFromId,
      blockIds: planned.map((b) => b.id).slice(0, 50),
    };
    return { ...g, week, undo };
  }
}

/** A removed goal as its Undo carries it (WI-167, T1-9): the row and the times it took. */
const removedGoalInput = z.object({
  id: z
    .string()
    .regex(/^[A-Za-z0-9_-]{1,40}$/)
    .optional(),
  weekStart: z.iso.date(),
  title: z.string().trim().min(1).max(160),
  category: z.string().max(60).nullable(),
  goalId: z.string().max(60).nullable(),
  target: z.number().int().min(1).max(1000).nullable(),
  targetUnit: z.string().max(40).nullable(),
  startCount: z.number().int().min(0).max(1000),
  durationMinutes: z.number().int().min(1).max(600).nullable(),
  dsaProblemId: z.string().max(60).nullable(),
  roadmapItemId: z.string().max(60).nullable(),
  independent: z.boolean(),
  listed: z.boolean(),
  day: z.iso.date().nullable(),
  ordering: z.number().int().min(0).max(1000),
  carriedFromId: z.string().max(60).nullable(),
  blockIds: z.array(z.string().min(1).max(60)).max(50),
});
type RemovedGoal = z.infer<typeof removedGoalInput>;

/**
 * Undo of Remove on Goal (WI-167, the final audit's T1-9): the goal comes back as it was, with
 * its own id, its day, its place in the list and the planned times Remove took. Under the owner
 * lock, every id looked up under the owner's id, so a payload from the browser can only ever
 * bring back the owner's own goal; links that no longer point at the owner's records are left
 * out, a full week refuses it, and a second Undo finds it in place and changes nothing.
 */
export async function restoreRemovedGoal(user: ScheduleUser, raw: unknown) {
  const p = removedGoalInput.parse(raw);
  if (!isWeekStart(p.weekStart))
    throw new UserError('A week starts on Monday.');
  if (p.day && !inWeekDays(p.weekStart, p.day))
    throw new UserError('Choose a day in that week.');
  return locked(user.id, async (tx) => {
    if (p.id) {
      const there = await tx.weekGoal.findUnique({
        where: { id: p.id },
        select: { userId: true },
      });
      if (there && there.userId !== user.id)
        throw new Error('Nothing to undo.');
      if (there) return 'Goal restored.';
    }
    const [goal, problem, item, from] = await Promise.all([
      p.goalId
        ? tx.goal.findFirst({ where: { id: p.goalId, userId: user.id } })
        : null,
      p.dsaProblemId
        ? tx.dsaProblem.findFirst({
            where: { id: p.dsaProblemId, userId: user.id },
          })
        : null,
      p.roadmapItemId
        ? tx.roadmapItem.findFirst({
            where: { id: p.roadmapItemId, userId: user.id },
          })
        : null,
      p.carriedFromId
        ? tx.weekGoal.findFirst({
            where: {
              id: p.carriedFromId,
              userId: user.id,
              carriedTo: { is: null },
            },
          })
        : null,
    ]);
    // A problem's or an item's goal whose problem or item is gone cannot come back as it was.
    if ((p.dsaProblemId && !problem) || (p.roadmapItemId && !item))
      throw new UserError(
        'What this goal was for is gone, so it stays removed.',
      );
    const link = problem ?? item;
    if (
      link &&
      (await tx.weekGoal.findFirst({
        where: {
          AND: [
            inWeek(user.id, p.weekStart),
            problem
              ? { dsaProblemId: problem.id }
              : { roadmapItemId: item!.id },
          ],
        },
      }))
    )
      return 'Already in this week.';
    const room = await checkRoom(tx, user.id, p.weekStart);
    await tx.weekGoal.updateMany({
      where: {
        AND: [inWeek(user.id, p.weekStart), { ordering: { gte: p.ordering } }],
      },
      data: { ordering: { increment: 1 } },
    });
    const made = await tx.weekGoal.create({
      data: {
        ...(p.id ? { id: p.id } : {}),
        userId: user.id,
        weekStart: date(p.weekStart),
        title: p.title,
        category: p.category,
        goalId: goal?.id ?? null,
        target: p.target,
        targetUnit: p.target ? p.targetUnit : null,
        startCount: p.startCount,
        durationMinutes: p.durationMinutes,
        dsaProblemId: problem?.id ?? null,
        roadmapItemId: item?.id ?? null,
        independent: !!problem && p.independent,
        listed: p.listed,
        day: p.day ? date(p.day) : null,
        ordering: Math.min(p.ordering, room.count),
        carriedFromId: from?.id ?? null,
      },
    });
    // Its planned times come back: only the owner's, only those Remove took (cancelled as
    // "Deleted", nothing recorded on them since).
    if (p.blockIds.length)
      await tx.timeBlock.updateMany({
        where: {
          id: { in: p.blockIds },
          dailyPlan: { userId: user.id },
          status: 'CANCELLED',
          skipReason: 'Deleted',
          sessions: { none: {} },
        },
        data: {
          status: 'PLANNED',
          skipReason: null,
          ...(made.dsaProblemId || made.roadmapItemId
            ? {}
            : { weekGoalId: made.id }),
        },
      });
    await renumber(tx, user.id, p.weekStart);
    return 'Goal restored.';
  });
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
 * A goal's time moved to another day (WI-167, the final audit's T1-5: Home's Move edits the
 * time, and the goal stayed set for the old day, so Home and Goal disagreed). An open goal set
 * for the day the time left goes with it, once no other time of it is still to do there: to the
 * new day inside its week, or, outside it, back to any day of its week. Inside the caller's
 * owner lock, the caller's own block, only the owner's goals.
 */
export async function followGoalDayIn(
  tx: Tx,
  user: ScheduleUser,
  block: {
    id: string;
    weekGoalId: string | null;
    dsaProblemId: string | null;
    roadmapItemId: string | null;
  },
  from: string,
  to: string,
) {
  if (from === to) return 0;
  const links: Prisma.WeekGoalWhereInput[] = [
    ...(block.weekGoalId ? [{ id: block.weekGoalId }] : []),
    ...(block.dsaProblemId ? [{ dsaProblemId: block.dsaProblemId }] : []),
    ...(block.roadmapItemId ? [{ roadmapItemId: block.roadmapItemId }] : []),
  ];
  if (!links.length) return 0;
  const week = weekOf(from);
  const goals = await tx.weekGoal.findMany({
    where: {
      AND: [
        inWeek(user.id, week),
        {
          day: date(from),
          completedAt: null,
          settledAt: null,
          OR: links,
        },
      ],
    },
    select: { id: true, dsaProblemId: true, roadmapItemId: true },
  });
  let moved = 0;
  for (const g of goals) {
    const left = await tx.timeBlock.count({
      where: {
        id: { not: block.id },
        dailyPlan: { userId: user.id, date: date(from) },
        status: { in: ['PLANNED', 'IN_PROGRESS'] },
        ...(g.dsaProblemId
          ? { dsaProblemId: g.dsaProblemId }
          : g.roadmapItemId
            ? { roadmapItemId: g.roadmapItemId }
            : { weekGoalId: g.id }),
      },
    });
    if (left) continue;
    await tx.weekGoal.update({
      where: { id: g.id },
      data: { day: inWeekDays(week, to) ? date(to) : null },
    });
    moved += 1;
  }
  return moved;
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
  // Off its day to "any day" puts it off too, so it is the week's one move (WI-180 review).
  if (!day) {
    if (g.day)
      await countMoveIn(
        tx,
        user.id,
        g.id,
        g.day.toISOString().slice(0, 10),
        '9999-12-31',
      );
    return tx.weekGoal.update({ where: { id: g.id }, data: { day: null } });
  }
  // To a later day counts as its one move of the week (WI-180).
  await countMoveIn(
    tx,
    user.id,
    g.id,
    g.day ? g.day.toISOString().slice(0, 10) : null,
    day,
  );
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
 * A goal moves to a later day once a week (WI-180, the owner's rule of 2026-12-15: "we tend to
 * put things off"). The first such move records the day it left (`movedFrom`); another from a
 * different day is refused in words. The same move touching several of its times at once (one
 * press) counts once. Pulling a goal earlier, or giving a goal for any day its day, never
 * counts. Under the caller's owner lock.
 */
export async function countMoveIn(
  tx: Tx,
  userId: string,
  weekGoalId: string,
  from: string | null,
  to: string,
) {
  if (!movesLater(from, to)) return;
  const g = await tx.weekGoal.findFirst({
    where: { id: weekGoalId, userId },
    select: { id: true, movedFrom: true },
  });
  if (!g) return;
  const was = g.movedFrom?.toISOString().slice(0, 10) ?? null;
  if (was && was !== from) throw new UserError(MOVED_ONCE);
  if (!was)
    await tx.weekGoal.update({
      where: { id: g.id },
      data: { movedFrom: date(from!) },
    });
}

/**
 * A routine's goal is done once none of its days is left to do (WI-180): every linked row
 * completed, the removed ones aside, at least one of them done. Recorded at the time of its last
 * day's Done. Called after linking and after a day is removed; a Done press goes through
 * `fulfilFromBlockIn`. Under the caller's owner lock.
 */
export async function finishRoutineIfDoneIn(
  tx: Tx,
  userId: string,
  weekGoalId: string,
) {
  const g = await tx.weekGoal.findFirst({
    where: { id: weekGoalId, userId, routineKey: { not: null } },
    select: { id: true, completedAt: true, settledAt: true },
  });
  if (!g || g.completedAt || g.settledAt) return 0;
  const rows = await tx.timeBlock.findMany({
    where: { weekGoalId, status: { not: 'CANCELLED' } },
    select: { status: true, completedAt: true },
  });
  if (!rows.length || rows.some((r) => r.status !== 'COMPLETED')) return 0;
  const last = rows
    .map((r) => r.completedAt)
    .filter((d): d is Date => !!d)
    .sort((a, b) => +b - +a)[0];
  await tx.weekGoal.update({
    where: { id: g.id },
    data: { completedAt: last ?? new Date() },
  });
  return 1;
}

/**
 * A routine is one goal of its week (WI-180, the owner's ask of 2026-12-15: "a routine's goal and
 * one I add must behave the same"). Each routine with planned rows in the week gets one week
 * goal (`routineKey`, one a routine a week), and its rows are linked to it by `weekGoalId`, so
 * Start, Done, Move and the Big 3 work on it as on any goal. Idempotent; usually one count and
 * nothing else. Called where the week is shown (Home, Goal), after the days are planned.
 */
export async function ensureRoutineGoals(
  user: ScheduleUser,
  weekStart: string,
  now = new Date(),
) {
  // A week that ended keeps what it recorded (WI-180 review): its routines stay rows, counted
  // as they were (`routineGoals`), and are never made goals afterwards.
  if (weekStart < weekOf(dayKey(now, user.timezone))) return 0;
  const loose = {
    routineKey: { not: null },
    weekGoalId: null,
    status: { not: 'CANCELLED' as const },
    dailyPlan: {
      userId: user.id,
      date: { gte: date(weekStart), lte: date(shiftDay(weekStart, 6)) },
    },
  };
  if (!(await db().timeBlock.count({ where: loose }))) return 0;
  return locked(user.id, async (tx) => {
    const rows = await tx.timeBlock.findMany({
      where: loose,
      orderBy: { plannedStart: 'asc' },
      select: {
        id: true,
        routineKey: true,
        title: true,
        category: true,
        plannedStart: true,
        plannedEnd: true,
      },
    });
    let linked = 0;
    for (const key of new Set(rows.map((r) => r.routineKey!))) {
      const mine = rows.filter((r) => r.routineKey === key);
      const first = mine[0];
      const goal =
        (await tx.weekGoal.findFirst({
          where: { ...inWeek(user.id, weekStart), routineKey: key },
        })) ??
        (await tx.weekGoal.create({
          data: {
            userId: user.id,
            weekStart: date(weekStart),
            title: first.title,
            category: first.category,
            routineKey: key,
            durationMinutes: Math.max(
              1,
              Math.round((+first.plannedEnd - +first.plannedStart) / 60_000),
            ),
            listed: true,
            ordering: (await checkRoom(tx, user.id, weekStart)).count,
          },
        }));
      const done = await tx.timeBlock.updateMany({
        where: { id: { in: mine.map((r) => r.id) } },
        data: { weekGoalId: goal.id },
      });
      linked += done.count;
      // Its days may all be done already (finished before they were linked).
      await finishRoutineIfDoneIn(tx, user.id, goal.id);
    }
    return linked;
  });
}

/**
 * A goal typed straight into an empty Big 3 place (WI-181, the owner's ask of 2026-12-15): it is
 * one of the week's goals, for any day, and takes the first free place, in one transaction under
 * the owner lock. Refused in words when the three are chosen or the week has ended.
 */
export async function addBigThree(
  user: ScheduleUser,
  raw: unknown,
  now = new Date(),
) {
  const input = z
    .object({
      weekStart: z.iso.date(),
      title: z.string().trim().min(1).max(160),
    })
    .parse(raw);
  return locked(user.id, async (tx) => {
    if (weekOver(input.weekStart, dayKey(now, user.timezone)))
      throw new UserError('That week has ended; its Big 3 stay as they were.');
    const taken = await tx.weekGoal.findMany({
      where: { ...inWeek(user.id, input.weekStart), bigRank: { not: null } },
      select: { bigRank: true },
    });
    const place = freeBigPlace(taken.map((t) => t.bigRank));
    if (place == null)
      throw new UserError('This week’s Big 3 are chosen. Take one off first.');
    const g = await addOwnGoalIn(
      tx,
      user,
      { title: input.title, weekStart: input.weekStart },
      now,
    );
    return tx.weekGoal.update({
      where: { id: g.id },
      data: { bigRank: place },
    });
  });
}

/**
 * Puts a goal among its week's Big 3, or takes it off (WI-179). Three at most a week: a fourth
 * is refused in words. A goal keeps its place when another leaves (places are 1 to 3, the
 * first free one is given). A week that ended is read, not changed; a done goal may still be
 * starred, it counts as done. Under the owner lock.
 */
export async function setBigThree(
  user: ScheduleUser,
  goalId: string,
  on: boolean,
  now = new Date(),
) {
  return locked(user.id, async (tx) => {
    const g = await owned(tx, user.id, goalId);
    const week = mustWeek(g);
    if (weekOver(week, dayKey(now, user.timezone)))
      throw new UserError('That week has ended; its Big 3 stay as they were.');
    if (!on)
      return tx.weekGoal.update({
        where: { id: g.id },
        data: { bigRank: null },
      });
    if (g.settledAt)
      throw new UserError(
        'This goal was carried or dropped; star it in the week it is in now.',
      );
    if (g.bigRank) return g;
    const taken = await tx.weekGoal.findMany({
      where: { ...inWeek(user.id, week), bigRank: { not: null } },
      select: { bigRank: true },
    });
    const place = freeBigPlace(taken.map((t) => t.bigRank));
    if (place == null)
      throw new UserError('This week’s Big 3 are chosen. Take one off first.');
    return tx.weekGoal.update({
      where: { id: g.id },
      data: { bigRank: place },
    });
  });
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
  // Settled once, settled (WI-167, the final audit's T1-6): the same answer again is told so,
  // the other one is refused in words. A tab left open never turns a carry into a drop or
  // carries a goal that was dropped; read under the owner lock, from the row just read.
  if (g.settledAt) {
    const carried = await carriedOn(tx, user.id, g, week);
    const thisWeek = weekOf(dayKey(now, user.timezone));
    if (carried && decision === 'carry') return { ...carried, already: true };
    if (!carried && decision === 'drop') return { ...g, already: true };
    if (carried) {
      const to = carried.weekStart?.toISOString().slice(0, 10) ?? '';
      throw new UserError(
        `Already carried to ${to === thisWeek ? 'this week' : to > thisWeek ? 'next week' : 'a later week'}, so it is not dropped.`,
      );
    }
    throw new UserError('Already dropped, so it is not carried.');
  }
  // A Big 3 settled while its week still runs gives its place back (WI-179): Done is refused on
  // it now, so a star kept there could never be earned. At the week's end it keeps its star, so
  // the ticket book says what that week's Big 3 were.
  const settled = {
    settledAt: now,
    ...(weekOver(week, dayKey(now, user.timezone)) ? {} : { bigRank: null }),
  };
  if (decision === 'drop')
    return tx.weekGoal.update({ where: { id }, data: settled });
  // A day past Sunday names its week; otherwise this week, or next week from the goal's own
  // Sunday evening, when Close the week carries it (WI-157).
  const to = day ? weekOf(day) : carryTo(week, now, user.timezone);
  if (!to || to <= week)
    throw new UserError('This goal’s week is not over yet. It stays here.');
  const already = await tx.weekGoal.findUnique({
    where: { carriedFromId: g.id },
  });
  if (already) return { ...already, already: true };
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
    await tx.weekGoal.update({ where: { id }, data: settled });
    return same;
  }
  const room = await checkRoom(tx, user.id, to);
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
      listed: true,
      day: pin,
      ordering: room.count,
      carriedFromId: g.id,
    },
  });
  await tx.weekGoal.update({ where: { id }, data: settled });
  return made;
}

/**
 * Where a settled goal was carried, if it was: the row it continues as, or (WI-156, ARCH-12)
 * the same problem's or topic's goal of a later week that was there when it was settled, as
 * `weekOutcomes` reads it. Null: it was dropped.
 */
async function carriedOn(tx: Tx, userId: string, g: Row, week: string) {
  const row = await tx.weekGoal.findUnique({ where: { carriedFromId: g.id } });
  if (row || !g.settledAt || (!g.dsaProblemId && !g.roadmapItemId)) return row;
  return tx.weekGoal.findFirst({
    where: {
      userId,
      weekStart: { gt: date(week) },
      createdAt: { lte: g.settledAt },
      ...(g.dsaProblemId
        ? { dsaProblemId: g.dsaProblemId }
        : { roadmapItemId: g.roadmapItemId }),
    },
    orderBy: { weekStart: 'asc' },
  });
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
          // A routine's goal is never carried (WI-180): next week has its own.
          { completedAt: null, settledAt: null, routineKey: null },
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
  // A routine's goal is done once every one of its days that week is (WI-180, the owner's
  // choice of 2026-12-15).
  if (
    g.routineKey &&
    (await tx.timeBlock.count({
      where: {
        weekGoalId: g.id,
        status: { notIn: ['COMPLETED', 'CANCELLED'] },
      },
    }))
  )
    return 0;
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
  const g = await tx.weekGoal.findFirst({
    where: { id: weekGoalId, userId: user.id },
    include: WITH_WEEK,
  });
  // A routine's goal was done because all its days were; any day reset reopens it (WI-180).
  const other = g?.routineKey
    ? 0
    : await tx.timeBlock.count({
        where: { weekGoalId, status: 'COMPLETED', id: { not: blockId } },
      });
  if (other) return 0;
  if (!g || goalKind(g) !== 'own' || g.target || !g.completedAt) return 0;
  // A routine's goal is done because all its days were; a day reset reopens it while its week
  // is on, whatever day it was finished (WI-181 review). Any other goal keeps WI-156's rule.
  if (g.routineKey) {
    const week = weekOfRow(g);
    if (week && weekOver(week, dayKey(now, user.timezone)))
      throw new UserError('That week has ended; its days stay as they were.');
  } else mustChange(g, 'undo', user, now);
  await tx.weekGoal.update({
    where: { id: g.id },
    data: { completedAt: null },
  });
  return 1;
}
