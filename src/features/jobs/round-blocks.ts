import 'server-only';
import { ownedRound, type Tx } from './owned';
import { roundEnd, scheduleBlockTitle } from './domain';
import { locked, type ScheduleUser } from '@/server/lock';
import { dayKey } from '@/lib/time';
import { RUNNING_ON_INTERVIEW } from '@/features/deletes/domain';
import { clearBlockReminders } from '@/features/schedule/service';

/** An interview's block on the schedule follows its round: renamed, settled, moved or added back (WI-132). */
/**
 * A block the round form named "Company — Round" follows a rename of the round or the
 * company; a title the owner wrote on the block is never touched.
 */
export async function renameScheduleBlock(
  tx: Tx,
  user: ScheduleUser,
  roundId: string,
  from: string,
  to: string,
) {
  if (from === to) return;
  await tx.timeBlock.updateMany({
    where: {
      interviewRoundId: roundId,
      dailyPlan: { userId: user.id },
      title: from,
    },
    data: { title: to },
  });
}

/**
 * The linked block follows the round's result: a cancelled or missed interview cancels
 * its block (Today and Plan stop asking about it), a completed one completes it.
 */
export async function settleScheduleBlock(
  tx: Tx,
  user: ScheduleUser,
  roundId: string,
  status: 'COMPLETED' | 'CANCELLED' | 'NO_SHOW',
  now: Date,
) {
  const block = await tx.timeBlock.findFirst({
    where: { interviewRoundId: roundId, dailyPlan: { userId: user.id } },
    include: { sessions: { where: { endedAt: null }, select: { id: true } } },
  });
  if (!block || !['PLANNED', 'IN_PROGRESS'].includes(block.status)) return;
  // WI-145: a running session stays on a live block; the owner stops it first, as on a delete.
  if (block.sessions.length) throw new Error(RUNNING_ON_INTERVIEW);
  await tx.timeBlock.update({
    where: { id: block.id },
    data:
      status === 'COMPLETED'
        ? { status: 'COMPLETED', completedAt: now, isOverride: true }
        : { status: 'CANCELLED', isOverride: true },
  });
}

/** The day's plan a block at this instant belongs to, by the owner's calendar day. */
async function planFor(tx: Tx, user: ScheduleUser, at: Date) {
  const day = dayKey(at, user.timezone);
  return tx.dailyPlan.upsert({
    where: { userId_date: { userId: user.id, date: new Date(day) } },
    create: { userId: user.id, date: new Date(day) },
    update: {},
  });
}

/** A new block for a round at its time, named "Company — Round" (one calendar concept, WI-006). */
async function planRoundBlock(
  tx: Tx,
  user: ScheduleUser,
  round: {
    id: string;
    title: string;
    application: { company: string };
    scheduledStart: Date;
    scheduledEnd: Date | null;
  },
) {
  const plan = await planFor(tx, user, round.scheduledStart);
  return tx.timeBlock.create({
    data: {
      dailyPlanId: plan.id,
      title: scheduleBlockTitle(round.application.company, round.title),
      category: 'INTERVIEW',
      plannedStart: round.scheduledStart,
      plannedEnd:
        round.scheduledEnd ?? new Date(+round.scheduledStart + 3600000),
      priority: 1,
      isOverride: true,
      interviewRoundId: round.id,
    },
  });
}

/**
 * Keeps a round's schedule block on the same appointment (one calendar concept, WI-006).
 * WI-160 (ARCH-1): the block's state decides. A running session on it refuses the move, as a
 * result and a delete do (WI-145). A block that is done, or has time recorded on it, keeps its
 * day and its time (WI-156: a finished goal keeps its time): it lets go of the round, and the
 * round gets a new block at its new time.
 */
export async function moveScheduleBlock(
  tx: Tx,
  user: ScheduleUser,
  round: {
    id: string;
    title: string;
    application: { company: string };
  },
  interval: { scheduledStart: Date; scheduledEnd: Date | null },
) {
  const block = await tx.timeBlock.findFirst({
    where: { interviewRoundId: round.id, dailyPlan: { userId: user.id } },
    include: { sessions: { select: { endedAt: true } } },
  });
  if (!block) return;
  if (block.sessions.some((s) => !s.endedAt))
    throw new Error(RUNNING_ON_INTERVIEW);
  if (block.status === 'COMPLETED' || block.sessions.length) {
    await tx.timeBlock.update({
      where: { id: block.id },
      data: { interviewRoundId: null },
    });
    await planRoundBlock(tx, user, { ...round, ...interval });
    return;
  }
  const plan = await planFor(tx, user, interval.scheduledStart);
  await tx.timeBlock.update({
    where: { id: block.id },
    data: {
      dailyPlanId: plan.id,
      plannedStart: interval.scheduledStart,
      plannedEnd:
        interval.scheduledEnd ?? new Date(+interval.scheduledStart + 3600000),
      isOverride: true,
      // A rescheduled interview is on again: a cancelled or skipped block comes back.
      ...(block.status === 'CANCELLED' || block.status === 'SKIPPED'
        ? { status: 'PLANNED' as const, skipReason: null, completedAt: null }
        : {}),
    },
  });
}

/**
 * A future interview cancelled because its application closed (WI-160, ARCH-2): its block
 * leaves the plan with the same guards as a reschedule. A running session refuses the close;
 * a block that is done, or has time recorded on it, stays as it is. Returns the block it
 * cancelled, for Undo.
 */
export async function cancelRoundBlock(
  tx: Tx,
  user: ScheduleUser,
  roundId: string,
) {
  const block = await tx.timeBlock.findFirst({
    where: { interviewRoundId: roundId, dailyPlan: { userId: user.id } },
    include: { sessions: { select: { endedAt: true } } },
  });
  if (!block || !['PLANNED', 'IN_PROGRESS'].includes(block.status)) return null;
  if (block.sessions.some((s) => !s.endedAt))
    throw new Error(RUNNING_ON_INTERVIEW);
  if (block.sessions.length) return null;
  await tx.timeBlock.update({
    where: { id: block.id },
    data: { status: 'CANCELLED', isOverride: true },
  });
  await clearBlockReminders(tx, user.id, block.id);
  return block.id;
}

/**
 * Puts an interview on the dated schedule as one TimeBlock linked to the round; that block is
 * what syncs to Google Calendar. Idempotent: an existing linked block is returned.
 */
export async function addInterviewToSchedule(
  user: ScheduleUser,
  roundId: string,
) {
  return locked(user.id, async (tx) => {
    const round = await ownedRound(tx, user.id, roundId);
    const existing = await tx.timeBlock.findFirst({
      where: { interviewRoundId: round.id, dailyPlan: { userId: user.id } },
    });
    if (round.status !== 'SCHEDULED')
      throw new Error(
        'Only scheduled interviews can be added to the schedule.',
      );
    if (existing) {
      if (!['CANCELLED', 'SKIPPED'].includes(existing.status)) return existing;
      // Added back after a cancellation: the same block, on the round's current time.
      const plan = await planFor(tx, user, round.scheduledStart);
      return tx.timeBlock.update({
        where: { id: existing.id },
        data: {
          dailyPlanId: plan.id,
          status: 'PLANNED',
          skipReason: null,
          completedAt: null,
          plannedStart: round.scheduledStart,
          plannedEnd: roundEnd(round),
          isOverride: true,
        },
      });
    }
    return planRoundBlock(tx, user, round);
  });
}
