import 'server-only';
import { z } from 'zod';
import type { Prisma } from '@/generated/prisma/client';
import { ownedBlock, clearBlockReminders } from '@/features/schedule/service';
import { locked, type ScheduleUser } from '@/server/lock';
import { interval, dateInput } from '@/features/schedule/domain';
import { localTime } from '@/lib/validation';
import { db } from '@/server/db';
import { UserError } from '@/lib/action-error';
import { clockTime, minutes } from '@/lib/time';
import { completedLine, formatDuration } from '@/features/schedule/row';
import { fulfilFromBlockIn, reopenFromBlockIn } from '@/features/week/service';
import { doneRefused, workedMs } from '@/features/week/domain';
import {
  appendNote,
  INTENTION_MAX,
  LEARNED_MAX,
  soundsLine,
} from './focus-domain';
const focusLines = z.object({
  intention: z.string().max(INTENTION_MAX).optional(),
  learned: z.string().max(LEARNED_MAX).optional(),
  sound: z.string().max(40).optional(),
});
type FocusLines = { intention?: string; learned?: string; sound?: string };
/**
 * `lines` are the Focus session's words (WI-027): an intention kept on the session that
 * starts, a learned line appended when the running session stops or completes, and the
 * ambient sounds that played (WI-035) appended after it.
 */
export async function execute(
  user: ScheduleUser,
  id: string,
  action: 'start' | 'stop' | 'complete' | 'skip' | 'cancel' | 'reset',
  reason = '',
  now = new Date(),
  lines: FocusLines = {},
) {
  return locked(user.id, (tx) =>
    executeIn(tx, user, id, action, reason, now, lines),
  );
}
/** `execute` inside a transaction that already holds the owner lock (Close the Day, WI-029). */
export async function executeIn(
  tx: Prisma.TransactionClient,
  user: ScheduleUser,
  id: string,
  action: 'start' | 'stop' | 'complete' | 'skip' | 'cancel' | 'reset',
  reason = '',
  now = new Date(),
  lines: FocusLines = {},
  /** Close the day settles a day that is ending: its Done is not held for the goal's time. */
  gate = true,
) {
  const { intention, learned, sound } = focusLines.parse(lines);
  const b = await ownedBlock(tx, user.id, id);
  const running = await tx.actualSession.findFirst({
    where: { userId: user.id, endedAt: null },
  });
  if (action === 'start') {
    if (running) {
      if (running.taskId === id) return;
      throw new Error(
        'Another session is running. Pause or complete it first.',
      );
    }
    if (!['PLANNED', 'IN_PROGRESS'].includes(b.status))
      throw new Error('Reset this goal before starting it.');
    const recordedAhead = await tx.actualSession.findFirst({
      where: { userId: user.id, endedAt: { gt: now } },
    });
    if (recordedAhead)
      throw new Error(
        'Recorded actual time extends beyond now. Resolve that entry before starting a session.',
      );
    await tx.actualSession.create({
      data: {
        userId: user.id,
        taskId: id,
        goalId: b.goalId,
        category: b.category,
        startedAt: now,
        notes: appendNote(null, 'Intention', intention),
      },
    });
    await tx.timeBlock.update({
      where: { id },
      data: { status: 'IN_PROGRESS', isOverride: true },
    });
  } else {
    const ownSession = running?.taskId === id ? running : null;
    if (action === 'complete' && b.status === 'COMPLETED' && !ownSession)
      return;
    // Done on its own day, once its time is over (WI-180; WI-182: a running session does not
    // open it either, the owner adjusts the time instead); a day gone by takes Done.
    // An interview ends when it ends: its goal is not held for its length (WI-182 review).
    if (action === 'complete' && gate && !b.interviewRoundId) {
      const refused = doneRefused(
        {
          day: b.dailyPlan.date.toISOString().slice(0, 10),
          start: b.plannedStart,
          end: b.plannedEnd,
          workedMs: workedMs(b.sessions, now),
        },
        now,
        user.timezone,
      );
      if (refused) throw new UserError(refused);
    }
    if (['skip', 'cancel', 'reset'].includes(action) && ownSession)
      throw new Error('Pause the running session before changing its status.');
    if (action === 'stop' && !ownSession)
      throw new Error('No running session is linked to this goal.');
    if (ownSession && ['stop', 'complete'].includes(action)) {
      if (now <= ownSession.startedAt)
        throw new Error('Wait a moment before stopping the session.');
      await tx.actualSession.update({
        where: { id: ownSession.id },
        data: {
          endedAt: now,
          notes: appendNote(
            appendNote(ownSession.notes, 'Learned', learned),
            'Sound',
            soundsLine(sound),
          ),
        },
      });
    }
    const status =
      action === 'complete'
        ? 'COMPLETED'
        : action === 'skip'
          ? 'SKIPPED'
          : action === 'cancel'
            ? 'CANCELLED'
            : 'PLANNED';
    await tx.timeBlock.update({
      where: { id },
      data: {
        status,
        completedAt: status === 'COMPLETED' ? now : null,
        isOverride: true,
        skipReason:
          action === 'skip' ? z.string().max(300).parse(reason) : null,
      },
    });
    // The block is an occurrence of one of the week's goals (WI-152): completing it completes
    // an uncounted goal of the owner's own, and resetting that occurrence reopens it.
    // Only the time that was completed reopens it: resetting a skipped time leaves a goal
    // finished another way as it is (WI-156).
    if (b.weekGoalId && action === 'complete')
      await fulfilFromBlockIn(tx, user, b.weekGoalId, now);
    if (b.weekGoalId && action === 'reset' && b.status === 'COMPLETED')
      await reopenFromBlockIn(tx, user, b.weekGoalId, b.id, now);
  }
  await clearBlockReminders(tx, user.id, id);
}
/** How long after a Start its Cancel takes the start back (WI-162, D18). */
export const CANCEL_START_MS = 60_000;
/**
 * Cancel within a minute of a Start (WI-162, decision D18): the session just started goes as if
 * it never was, and its goal's time goes back to planned, or is removed when the Start made it
 * (`made`). Only that session, still running, younger than a minute and with nothing linked to
 * it. A session that short never counts for anything, so the owner loses nothing. After a
 * minute stopping is Focus's job.
 */
export async function cancelStartIn(
  tx: Prisma.TransactionClient,
  user: ScheduleUser,
  {
    sessionId,
    made,
    status = 'PLANNED',
  }: {
    sessionId: string;
    made: boolean;
    /** What the time was before the Start (WI-162: a paused one stays In progress). */
    status?: 'PLANNED' | 'IN_PROGRESS';
  },
  now: Date,
) {
  const session = await tx.actualSession.findFirst({
    where: { id: sessionId, userId: user.id },
    include: {
      _count: { select: { dsaAttempts: true, learningActivities: true } },
    },
  });
  if (!session || session.endedAt)
    throw new UserError('This session is no longer running. Open Focus.');
  if (+now - +session.startedAt > CANCEL_START_MS + 5_000)
    throw new UserError(
      'More than a minute has passed. Stop it in Focus instead.',
    );
  if (session._count.dsaAttempts || session._count.learningActivities)
    throw new UserError('Something was recorded on it. Stop it in Focus.');
  await tx.actualSession.delete({ where: { id: session.id } });
  if (!session.taskId) return;
  if (made) {
    await tx.timeBlock.update({
      where: { id: session.taskId },
      data: { status: 'CANCELLED', skipReason: 'Deleted', completedAt: null },
    });
  } else {
    await tx.timeBlock.update({
      where: { id: session.taskId },
      data: { status, completedAt: null },
    });
  }
  await clearBlockReminders(tx, user.id, session.taskId);
}

const manualSessionInput = z.object({
  id: z.string().min(1),
  day: dateInput,
  endDay: dateInput,
  startLocal: localTime,
  endLocal: localTime,
  notes: z.string().max(1000).default(''),
  /** "Save time and mark done" (WI-151): the owner's one press for both. */
  done: z.literal('1').optional(),
});
export async function logSession(
  user: ScheduleUser,
  raw: unknown,
  now = new Date(),
) {
  const input = manualSessionInput.parse(raw);
  const range = interval(
    input.day,
    input.startLocal,
    input.endDay,
    input.endLocal,
    user.timezone,
  );
  if (range.plannedEnd > now)
    throw new Error('Actual time cannot end in the future.');
  return locked(user.id, async (tx) => {
    const b = await ownedBlock(tx, user.id, input.id);
    const overlap = await tx.actualSession.findFirst({
      where: {
        userId: user.id,
        startedAt: { lt: range.plannedEnd },
        OR: [{ endedAt: null }, { endedAt: { gt: range.plannedStart } }],
      },
    });
    if (overlap)
      throw new Error(
        'This overlaps an existing actual session. Choose the time you actually worked outside that interval.',
      );
    await tx.actualSession.create({
      data: {
        userId: user.id,
        taskId: b.id,
        goalId: b.goalId,
        category: b.category,
        startedAt: range.plannedStart,
        endedAt: range.plannedEnd,
        notes: input.notes,
      },
    });
    await tx.timeBlock.update({
      where: { id: b.id },
      data: { isOverride: true },
    });
    await clearBlockReminders(tx, user.id, b.id);
    // The owner says this logged time finished it: Done is taken with it (WI-182 review: held
    // for the goal's length, it refused and took the logged time back with it).
    if (input.done && b.status === 'PLANNED')
      await executeIn(tx, user, b.id, 'complete', '', now, {}, false);
  });
}
export async function stopUnlinkedSession(
  user: ScheduleUser,
  id: string,
  now = new Date(),
) {
  return locked(user.id, async (tx) => {
    const session = await tx.actualSession.findFirst({
      where: { id, userId: user.id, endedAt: null, taskId: null },
    });
    if (!session)
      throw new Error('This unlinked session is no longer running.');
    if (now <= session.startedAt) throw new Error('End must be after start.');
    await tx.actualSession.update({ where: { id }, data: { endedAt: now } });
  });
}

/**
 * The message after Complete (WI-059): this block's recorded time and the next block still
 * planned today, with a link that starts it in Focus.
 */
export async function completedMessage(
  user: ScheduleUser,
  id: string,
  now = new Date(),
) {
  const block = await db().timeBlock.findFirst({
    where: { id, dailyPlan: { userId: user.id } },
    select: {
      dailyPlanId: true,
      sessions: { select: { startedAt: true, endedAt: true } },
    },
  });
  if (!block) return 'Done.';
  const next = await db().timeBlock.findFirst({
    where: {
      dailyPlanId: block.dailyPlanId,
      status: 'PLANNED',
      plannedStart: { gt: now },
    },
    orderBy: { plannedStart: 'asc' },
    select: { id: true, title: true, plannedStart: true },
  });
  const recorded = block.sessions.reduce(
    (n, s) => n + minutes(s.startedAt, s.endedAt ?? now),
    0,
  );
  return {
    message: completedLine(
      recorded,
      next
        ? { title: next.title, at: clockTime(next.plannedStart, user.timezone) }
        : null,
    ),
    link: next
      ? { href: `/focus?block=${next.id}`, label: 'Start' }
      : undefined,
  };
}

/**
 * Adjusts a goal's length while it is open (WI-182, the owner's ask of 2026-12-16: "ninety minutes
 * planned, an hour to give: let me adjust the session"): its end becomes its start plus the new
 * length, shorter or longer. Never shorter than the time already recorded on it, a minute at
 * least. The change is written on its latest session ("Time: 1h 30m → 1h"), so it is seen, and
 * Done opens at the new end. Under the owner lock.
 */
export async function adjustLength(
  user: ScheduleUser,
  raw: unknown,
  now = new Date(),
) {
  const input = z
    .object({
      id: z.string().min(1),
      minutes: z.coerce.number().int().min(1).max(600),
    })
    .parse(raw);
  return locked(user.id, async (tx) => {
    const b = await ownedBlock(tx, user.id, input.id);
    if (!['PLANNED', 'IN_PROGRESS'].includes(b.status))
      throw new UserError('Only a goal still open has its time adjusted.');
    // An interview's time is its round's, set on its application.
    if (b.interviewRoundId)
      throw new UserError('An interview’s time is changed on its application.');
    // Whole minutes recorded, rounded down: a length of exactly that is worked through, so
    // Done opens (20m30s recorded: 20 is allowed and done; 21 would wait thirty seconds).
    const recorded = Math.max(
      1,
      Math.floor(workedMs(b.sessions, now) / 60_000),
    );
    if (input.minutes < recorded)
      throw new UserError(
        `${recorded} min are already recorded on it; it cannot be shorter than that.`,
      );
    const before = minutes(b.plannedStart, b.plannedEnd);
    if (before === input.minutes)
      return { title: b.title, minutes: before, id: b.id };
    await tx.timeBlock.update({
      where: { id: b.id },
      data: {
        plannedEnd: new Date(+b.plannedStart + input.minutes * 60_000),
        isOverride: true,
      },
    });
    await clearBlockReminders(tx, user.id, b.id);
    const last = b.sessions.at(-1);
    if (last)
      await tx.actualSession.update({
        where: { id: last.id },
        data: {
          notes: appendNote(
            last.notes,
            'Time',
            `${formatDuration(before)} → ${formatDuration(input.minutes)}`,
          ),
        },
      });
    return { title: b.title, minutes: input.minutes, id: b.id };
  });
}
