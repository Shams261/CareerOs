import { EXTRA_WORK } from '@/features/schedule/row';
import 'server-only';
import { z } from 'zod';
import type { Prisma } from '@/generated/prisma/client';
import { locked, type ScheduleUser } from '@/server/lock';
import {
  clockTime,
  dayKey,
  hhmm,
  localInstant,
  minutes as minutesBetween,
} from '@/lib/time';
import { localTime } from '@/lib/validation';
import { shiftDay } from '@/lib/day';
import { UserError } from '@/lib/action-error';
import { DSA_ROADMAP_KEY, shownTitle } from '@/lib/item-href';
import { saveBlockIn } from '@/features/schedule/editing';
import { executeIn } from '@/features/execution/service';
import { recordAttemptIn } from '@/features/dsa/service';

type Tx = Prisma.TransactionClient;

/**
 * Logging in one tap (WI-149). The owner studied for weeks and logged almost none of it,
 * because a session, its block and the attempt were three separate chores. Here they are one:
 * Start from a problem or a lesson makes the block and the session together; the answer to
 * "How did it go?" is the attempt, with the session's own minutes; and work already done is
 * logged with a title, a kind and a length. Planned and actual time stay separate records, an
 * attempt stays append-only, and every id is looked up under the owner's.
 */
const target = z
  .string()
  .max(80)
  .regex(/^(problem|lesson):[A-Za-z0-9_-]+$/, 'Unknown target.');
const RESULT = { YES: 'GREEN', PARTIAL: 'YELLOW', NO: 'RED' } as const;
export const floorMinute = (d: Date) =>
  new Date(Math.floor(+d / 60_000) * 60_000);

/** What a target is called and which kind of work it is; a question item is its problem. */
export async function resolveTarget(tx: Tx, userId: string, value: string) {
  const [kind, id] = value.split(':');
  if (kind === 'lesson') {
    const item = await tx.roadmapItem.findFirst({
      where: { id, userId },
      select: {
        id: true,
        title: true,
        dsaProblemId: true,
        roadmap: { select: { key: true } },
      },
    });
    if (!item) throw new Error('Lesson not found in your workspace.');
    if (!item.dsaProblemId)
      return {
        target: `lesson:${item.id}`,
        // The goal is named as the screen names the item (WI-159, X).
        title: shownTitle(item.title),
        category: item.roadmap.key === DSA_ROADMAP_KEY ? 'DSA' : 'TECHNICAL',
      };
    return resolveTarget(tx, userId, `problem:${item.dsaProblemId}`);
  }
  const problem = await tx.dsaProblem.findFirst({
    where: { id, userId },
    select: { id: true, title: true },
  });
  if (!problem) throw new Error('Problem not found in your workspace.');
  return {
    target: `problem:${problem.id}`,
    title: problem.title,
    category: 'DSA',
  };
}

/** The block form's own fields for a window in the owner's zone. */
export const windowFields = (start: Date, end: Date, zone: string) => ({
  day: dayKey(start, zone),
  endDay: dayKey(end, zone),
  startLocal: hhmm(start, zone),
  endLocal: hhmm(end, zone),
});

/**
 * Start now, from a problem or a lesson: the block that is on at this moment takes the target
 * when it has none (the routine's "DSA practice" becomes this problem's session); otherwise a
 * block is added from now for the chosen length. The session starts in the same transaction,
 * so the one-running-session rule and its message apply as from Today.
 */
export async function startTarget(
  user: ScheduleUser,
  raw: unknown,
  now = new Date(),
) {
  const input = z
    .object({
      target,
      minutes: z.coerce.number().int().min(5).max(180).default(25),
    })
    .parse(raw);
  return locked(user.id, async (tx) => {
    const t = await resolveTarget(tx, user.id, input.target);
    return startOccurrenceIn(tx, user, t, input.minutes, now);
  });
}

/**
 * The occurrence a Start belongs to, and its session, inside the caller's lock (WI-152). In
 * order: the session already running for this very target (a double tap, a refresh or a second
 * tab starts nothing new); the block already on today's plan for it; the untargeted block that
 * is on now; else a new block from now.
 */
export async function startOccurrenceIn(
  tx: Tx,
  user: ScheduleUser,
  t: { target: string; title: string; category: string },
  minutes: number,
  now: Date,
) {
  const [kind, id] = t.target.split(':');
  const link =
    kind === 'problem'
      ? { dsaProblemId: id, roadmapItemId: null }
      : { dsaProblemId: null, roadmapItemId: id };
  const same =
    kind === 'problem' ? { dsaProblemId: id } : { roadmapItemId: id };
  const running = await tx.actualSession.findFirst({
    where: { userId: user.id, endedAt: null, task: same },
    select: { taskId: true },
  });
  if (running?.taskId) return { blockId: running.taskId, minutes };
  const today = {
    userId: user.id,
    date: new Date(dayKey(now, user.timezone)),
  };
  const open = {
    in: ['PLANNED', 'IN_PROGRESS'] as ('PLANNED' | 'IN_PROGRESS')[],
  };
  const planned = await tx.timeBlock.findFirst({
    where: { dailyPlan: today, status: open, ...same },
    orderBy: { plannedStart: 'asc' },
    select: { id: true },
  });
  let blockId: string;
  if (planned) blockId = planned.id;
  else {
    const current = await tx.timeBlock.findFirst({
      where: {
        dailyPlan: today,
        status: open,
        plannedStart: { lte: now },
        plannedEnd: { gt: now },
        interviewRoundId: null,
        dsaProblemId: null,
        roadmapItemId: null,
        weekGoalId: null,
      },
      orderBy: { plannedStart: 'asc' },
      select: { id: true },
    });
    if (current) {
      await tx.timeBlock.update({
        where: { id: current.id },
        data: { ...link, isOverride: true },
      });
      blockId = current.id;
    } else {
      const start = floorMinute(now);
      const made = await saveBlockIn(
        tx,
        user,
        {
          title: t.title.slice(0, 160),
          category: t.category,
          priority: 2,
          description: '',
          ...windowFields(
            start,
            new Date(+start + minutes * 60_000),
            user.timezone,
          ),
          target: t.target,
        },
        // A block for "now" may sit on a later block's start; the owner chose to start.
        true,
      );
      blockId = made.id;
    }
  }
  await executeIn(tx, user, blockId, 'start', '', now);
  return { blockId, minutes };
}

/**
 * Work already done, as one record: a completed block and its session, ending at `end` (now
 * unless the owner says when it ended). Refused when it would overlap time already recorded
 * (planned and actual time are separate records, and actual time is never counted twice).
 */
export async function recordPast(
  tx: Tx,
  user: ScheduleUser,
  work: {
    title: string;
    category: string;
    minutes: number;
    target?: string;
    /** The week's goal this work is an occurrence of (WI-152). */
    weekGoalId?: string;
  },
  end: Date,
) {
  end = floorMinute(end);
  const start = new Date(+end - work.minutes * 60_000);
  const overlap = await tx.actualSession.findFirst({
    where: {
      userId: user.id,
      startedAt: { lt: end },
      OR: [{ endedAt: null }, { endedAt: { gt: start } }],
    },
    select: { startedAt: true, endedAt: true },
  });
  if (overlap)
    throw new Error(
      overlap.endedAt
        ? `That overlaps time already recorded until ${clockTime(overlap.endedAt, user.timezone)}. Choose fewer minutes, or an end time before it began.`
        : 'A session is running. Stop it first, then log this.',
    );
  const made = await saveBlockIn(
    tx,
    user,
    {
      title: work.title.slice(0, 160),
      category: work.category,
      priority: 2,
      // Free work that was not on the list says so, and is no goal of the day.
      description: work.target || work.weekGoalId ? '' : EXTRA_WORK,
      ...windowFields(start, end, user.timezone),
      ...(work.target ? { target: work.target } : {}),
    },
    true,
  );
  const session = await tx.actualSession.create({
    data: {
      userId: user.id,
      taskId: made.id,
      category: work.category,
      startedAt: start,
      endedAt: end,
    },
    select: { id: true },
  });
  await tx.timeBlock.update({
    where: { id: made.id },
    data: {
      status: 'COMPLETED',
      completedAt: end,
      ...(work.weekGoalId ? { weekGoalId: work.weekGoalId } : {}),
    },
  });
  return { blockId: made.id, sessionId: session.id };
}

/**
 * When logged work ended: now, or the time the owner gives ("Ended at"). A time later than now
 * today is read as last night when that is within the last six hours (WI-166: work that
 * ended at 23:30, logged at 00:10); otherwise it is refused, and so is one the clocks skip.
 */
export function endedAt(
  endLocal: string | undefined,
  user: ScheduleUser,
  now: Date,
) {
  if (!endLocal) return now;
  const today = dayKey(now, user.timezone);
  const end = localInstant(today, endLocal, user.timezone);
  if (end <= now) return end;
  const lastNight = localInstant(shiftDay(today, -1), endLocal, user.timezone);
  if (+now - +lastNight <= LAST_NIGHT_MS) return lastNight;
  throw new UserError(
    'That end time is later than now. Choose an earlier one.',
  );
}
/** How far back a time later than now may be read as yesterday's (WI-166). */
const LAST_NIGHT_MS = 6 * 60 * 60_000;
const endLocalInput = z.preprocess(
  (v) => (v === '' || v == null ? undefined : v),
  localTime.optional(),
);

/** "Log what I did": a title, a kind, a length and when it ended (now unless said). */
export async function logWork(
  user: ScheduleUser,
  raw: unknown,
  now = new Date(),
) {
  return locked(user.id, (tx) => logWorkIn(tx, user, raw, now));
}
/** `logWork` inside the caller's owner lock (WI-162: Rumi's "log 30 minutes of arrays"). */
export async function logWorkIn(
  tx: Tx,
  user: ScheduleUser,
  raw: unknown,
  now: Date,
) {
  const input = z
    .object({
      title: z.string().trim().min(1, 'Say what you worked on.').max(160),
      // The owner's own word for the kind; none is "Other", never a guess at DSA (WI-152).
      category: z.preprocess(
        (v) => (typeof v === 'string' && v.trim() ? v : 'OTHER'),
        z.string().trim().min(1).max(80),
      ),
      minutes: z.coerce.number().int().min(5).max(600),
      endLocal: endLocalInput,
    })
    .parse(raw);
  const end = endedAt(input.endLocal, user, now);
  return recordPast(tx, user, input, end);
}

/**
 * Undo of work Rumi logged (WI-162): its time and its goal go, while nothing else was recorded
 * on them (no attempt or activity linked to the session, no other session on the goal). The
 * row stays as "Deleted", as when a goal is deleted, so a calendar sync takes its event away.
 */
export async function removeLoggedWorkIn(
  tx: Tx,
  user: ScheduleUser,
  { blockId, sessionId }: { blockId: string; sessionId: string },
) {
  const block = await tx.timeBlock.findFirst({
    where: { id: blockId, dailyPlan: { userId: user.id } },
    include: {
      sessions: {
        select: {
          id: true,
          _count: { select: { dsaAttempts: true, learningActivities: true } },
        },
      },
    },
  });
  if (!block || block.status === 'CANCELLED')
    throw new UserError('This work is no longer logged.');
  const [only] = block.sessions;
  if (
    block.sessions.length !== 1 ||
    only.id !== sessionId ||
    only._count.dsaAttempts ||
    only._count.learningActivities
  )
    throw new UserError(
      'More was recorded on this work since, so it stays. Change it on Home.',
    );
  await tx.actualSession.delete({ where: { id: sessionId } });
  await tx.timeBlock.update({
    where: { id: blockId },
    data: { status: 'CANCELLED', skipReason: 'Deleted', completedAt: null },
  });
}

/**
 * "How did it go?" in one tap. The answer is the attempt; the confidence follows it (on my
 * own → Solid, with hints → Okay, needed the solution → Shaky) and can be changed with a
 * detailed attempt. `blockId` is the session just finished for this problem: its recorded
 * minutes become the attempt's and its last session is linked, once. `minutes` with no block
 * logs that time as well, ending now.
 */
export async function quickAttempt(
  user: ScheduleUser,
  raw: unknown,
  now = new Date(),
) {
  const input = quickAttemptInput.parse(raw);
  return locked(user.id, (tx) => quickAttemptIn(tx, user, input, now));
}
const quickAttemptInput = z.object({
  problemId: z.string().min(1),
  requestId: z.uuid(),
  result: z.enum(['YES', 'PARTIAL', 'NO']),
  blockId: z.string().optional(),
  minutes: z.preprocess(
    (v) => (v === '' || v == null ? undefined : v),
    z.coerce.number().int().min(5).max(600).optional(),
  ),
});
/**
 * The same, inside the caller's owner lock (WI-162: Rumi's attempt card applies it under the
 * lock of its press).
 */
export async function quickAttemptIn(
  tx: Prisma.TransactionClient,
  user: ScheduleUser,
  raw: unknown,
  now: Date,
) {
  const input = quickAttemptInput.parse(raw);
  // A second press of the same submission returns the attempt already saved.
  const prior = await tx.dsaAttempt.findUnique({
    where: {
      userId_requestId: { userId: user.id, requestId: input.requestId },
    },
  });
  if (prior) return prior;
  const problem = await tx.dsaProblem.findFirst({
    where: { id: input.problemId, userId: user.id },
    select: { id: true, title: true },
  });
  if (!problem) throw new Error('Problem not found in your workspace.');
  let duration: number | undefined;
  let sessionId: string | undefined;
  if (input.blockId) {
    const block = await tx.timeBlock.findFirst({
      where: {
        id: input.blockId,
        dailyPlan: { userId: user.id },
        dsaProblemId: problem.id,
      },
      select: {
        sessions: {
          where: { endedAt: { not: null } },
          orderBy: { endedAt: 'desc' },
          select: {
            id: true,
            startedAt: true,
            endedAt: true,
            _count: {
              select: { dsaAttempts: { where: { problemId: problem.id } } },
            },
          },
        },
      },
    });
    // A session is spent by the first attempt on this problem logged with it: a stale page
    // saves the attempt alone, and the same minutes are never given to two attempts. An
    // attempt on another problem never spends them (WI-154).
    if (
      block?.sessions.length &&
      !block.sessions.some((s) => s._count.dsaAttempts)
    ) {
      const total = block.sessions.reduce(
        (n, s) => n + minutesBetween(s.startedAt, s.endedAt!),
        0,
      );
      duration = Math.min(1440, Math.max(1, total));
      sessionId = block.sessions[0].id;
    }
  } else if (input.minutes) {
    const past = await recordPast(
      tx,
      user,
      {
        title: problem.title,
        category: 'DSA',
        minutes: input.minutes,
        target: `problem:${problem.id}`,
      },
      now,
    );
    duration = input.minutes;
    sessionId = past.sessionId;
  }
  return recordAttemptIn(
    tx,
    user,
    {
      problemId: problem.id,
      requestId: input.requestId,
      confidenceAfter: RESULT[input.result],
      solvedIndependently: input.result,
      durationMinutes: duration,
    },
    now,
    sessionId,
  );
}
