import 'server-only';
import { memo } from '@/server/memo';
import { z } from 'zod';
import { db } from '@/server/db';
import { locked, type ScheduleUser } from '@/server/lock';
import { resourceUrl } from '@/lib/validation';
import { dayKey } from '@/lib/time';
import { dateInput } from '@/features/schedule/domain';
import {
  attemptInput,
  ladderState,
  markRevised as revisedData,
  SESSION_FOR_SELECT,
  sessionServes,
  settleLadder,
  startLadder,
} from './domain';
import { followPractice } from '@/features/roadmap/follow';
import { fulfilFromAttemptIn } from '@/features/week/service';
import type { Prisma } from '@/generated/prisma/client';
import { UserError } from '@/lib/action-error';
import { patternMeta } from './manifest';
/** Whether a topic is one of the curriculum's patterns, which the manifest finds by name. */
const curriculumPattern = (name: string) => !!patternMeta(name);
async function ownedProblem(
  tx: Prisma.TransactionClient,
  userId: string,
  id: string,
) {
  const p = await tx.dsaProblem.findFirst({ where: { id, userId } });
  if (!p) throw new Error('Problem not found in your workspace.');
  return p;
}
const topicInput = z.object({
  id: z.string().default(''),
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().max(1000).default(''),
  status: z.enum([
    'NOT_STARTED',
    'LEARNING',
    'NEEDS_REVISION',
    'INTERVIEW_READY',
    'COMPLETED',
    'PAUSED',
  ]),
  ordering: z.coerce.number().int().min(0).max(10000),
  current: z.boolean(),
});
export async function saveTopic(user: ScheduleUser, raw: unknown) {
  const data = topicInput.parse(raw);
  if (
    data.current &&
    ['PAUSED', 'COMPLETED', 'NOT_STARTED'].includes(data.status)
  )
    throw new Error(
      'Set a current topic to Learning, Revising or Interview ready.',
    );
  return locked(user.id, async (tx) => {
    const { id, current, ...fields } = data;
    const found = id ? await tx.dsaTopic.findUnique({ where: { id } }) : null;
    if (id && !found) throw new Error('Topic not found.');
    // A pattern of the curriculum is found by its name (ADR-032): a shared row is never
    // renamed, or the manifest would lose it (WI-154). Its label comes from the manifest.
    if (found && fields.name !== found.name && curriculumPattern(found.name))
      throw new UserError(
        "This pattern's name comes from the curriculum and can't be changed.",
      );
    const topic = id
      ? await tx.dsaTopic.update({ where: { id }, data: fields })
      : await tx.dsaTopic.create({ data: fields });
    if (current)
      await tx.user.update({
        where: { id: user.id },
        data: { currentDsaTopicId: topic.id },
      });
    else
      await tx.user.updateMany({
        where: { id: user.id, currentDsaTopicId: topic.id },
        data: { currentDsaTopicId: null },
      });
    return topic;
  });
}
/** One click from the Topics list; the same rule as the form's "Current topic" box. */
export async function setCurrentTopic(user: ScheduleUser, topicId: string) {
  return locked(user.id, async (tx) => {
    const found = await tx.dsaTopic.findUnique({ where: { id: topicId } });
    if (!found) throw new Error('Topic not found.');
    if (['PAUSED', 'COMPLETED'].includes(found.status))
      throw new Error(
        'Set a current topic to Learning, Revising or Interview ready.',
      );
    // Making a topic current starts it (WI-091): the import leaves every topic Not started.
    const topic =
      found.status === 'NOT_STARTED'
        ? await tx.dsaTopic.update({
            where: { id: found.id },
            data: { status: 'LEARNING' },
          })
        : found;
    await tx.user.update({
      where: { id: user.id },
      data: { currentDsaTopicId: topic.id },
    });
    return topic;
  });
}
export async function saveProblem(user: ScheduleUser, raw: unknown) {
  const input = z
    .object({
      id: z.string().default(''),
      title: z.string().trim().min(1).max(200),
      // A problem from a book or a whiteboard has no platform or link (WI-091).
      platform: z
        .string()
        .trim()
        .max(80)
        .transform((v) => v || 'Other'),
      problemUrl: z.union([z.literal(''), resourceUrl]),
      difficulty: z.enum(['EASY', 'MEDIUM', 'HARD']),
      topicId: z.string().min(1),
      notes: z.string().trim().max(2000).default(''),
      // WI-147: the owner's choice. Absent leaves it as it is; empty is "not classified".
      // A problem is never placed in a phase because of its name.
      phase: z
        .enum(['', 'ESSENTIALS', 'VARIATIONS', 'ADVANCED'])
        .nullable()
        .optional()
        .transform((v) => (v === undefined ? undefined : v || null)),
    })
    .parse(raw);
  return locked(user.id, async (tx) => {
    const { id, ...data } = input;
    if (!(await tx.dsaTopic.findUnique({ where: { id: data.topicId } })))
      throw new Error('Choose an existing topic.');
    if (id) {
      await ownedProblem(tx, user.id, id);
      return tx.dsaProblem.update({ where: { id }, data });
    }
    return tx.dsaProblem.create({ data: { ...data, userId: user.id } });
  });
}
export async function recordAttempt(
  user: ScheduleUser,
  raw: unknown,
  now = new Date(),
) {
  return locked(user.id, (tx) => recordAttemptIn(tx, user, raw, now));
}
/** `recordAttempt` inside a transaction that holds the owner lock (Rumi's cards, WI-103). */
export async function recordAttemptIn(
  tx: Prisma.TransactionClient,
  user: ScheduleUser,
  raw: unknown,
  now = new Date(),
  /** A finished session of the owner's that this attempt belongs to (WI-149). */
  sessionId?: string,
) {
  const input = attemptInput.parse(raw);
  const problem = await ownedProblem(tx, user.id, input.problemId);
  const prior = await tx.dsaAttempt.findUnique({
    where: {
      userId_requestId: { userId: user.id, requestId: input.requestId },
    },
  });
  if (prior) {
    if (
      prior.problemId !== input.problemId ||
      prior.confidenceAfter !== input.confidenceAfter ||
      prior.solvedIndependently !== input.solvedIndependently ||
      prior.durationMinutes !== (input.durationMinutes ?? null) ||
      prior.notes !== input.notes ||
      prior.mistake !== input.mistake
    )
      throw new Error(
        'This submission was already saved. Reload before recording another attempt.',
      );
    return prior;
  }
  // The session the attempt names when it is the owner's; else the session running now. Its
  // time is this problem's only when its block is for this problem, or for nothing and DSA
  // work (WI-154): an attempt on one problem never takes the session running for another.
  const session = sessionId
    ? await tx.actualSession.findFirst({
        where: { id: sessionId, userId: user.id },
        select: { id: true, ...SESSION_FOR_SELECT },
      })
    : await tx.actualSession.findFirst({
        where: { userId: user.id, endedAt: null, startedAt: { lte: now } },
        select: { id: true, ...SESSION_FOR_SELECT },
      });
  const attempt = await tx.dsaAttempt.create({
    data: {
      ...input,
      userId: user.id,
      attemptedAt: now,
      confidenceBefore: problem.attemptsCount ? problem.confidence : null,
      actualSessionId:
        session && sessionServes(session, problem.id) ? session.id : null,
    },
  });
  // The ladder (WI-094, WI-095): an attempt on a step's day counts as that revision; before
  // the day it is only an attempt and the ladder keeps its days; with no ladder, or a
  // finished one, it starts one from today. The confidence sets no date. A step whose day
  // has passed is settled as missed first, here under the lock (WI-154), so a late attempt
  // never counts as a revision that was missed.
  const today = dayKey(now, user.timezone);
  const settled = settleLadder(problem, today);
  const current = settled ? { ...problem, ...settled } : problem;
  const ladder = ladderState(
    { ...current, attemptsCount: problem.attemptsCount + 1 },
    today,
  );
  await tx.dsaProblem.update({
    where: { id: problem.id },
    data: {
      confidence: input.confidenceAfter,
      lastAttemptedAt: now,
      attemptsCount: { increment: 1 },
      ...settled,
      ...(ladder.state === 'due'
        ? revisedData(current)
        : ladder.state === 'upcoming'
          ? {}
          : startLadder(today)),
    },
  });
  await followPractice(tx, user.id, { problemId: problem.id }, now);
  // This week's goal for the problem (WI-152): "Practise" is met by any attempt, "Solve
  // independently" by one solved on the owner's own. The attempt itself is as recorded.
  await fulfilFromAttemptIn(
    tx,
    user,
    problem.id,
    input.solvedIndependently,
    now,
  );
  return attempt;
}
/** Moves the open step to another day by hand (the later steps keep their own days). */
export async function scheduleRevision(
  user: ScheduleUser,
  id: string,
  date: string,
  now = new Date(),
) {
  dateInput.parse(date);
  // A day already gone would be missed on the next read (WI-095).
  if (date < dayKey(now, user.timezone))
    throw new Error('Pick today or a later day.');
  return locked(user.id, async (tx) => {
    const p = await ownedProblem(tx, user.id, id);
    if (!p.attemptsCount)
      throw new Error('Record a first attempt before scheduling a revision.');
    if (!p.revisionStartedOn || !p.nextRevisionAt)
      throw new Error('No revision is open. Start the ladder first.');
    await tx.dsaProblem.update({
      where: { id },
      data: { nextRevisionAt: new Date(date), revisionManual: true },
    });
  });
}
/** Starts the 3 · 7 · 14 ladder today on a problem that has been attempted (WI-094). */
export async function startRevision(
  user: ScheduleUser,
  id: string,
  now = new Date(),
) {
  return locked(user.id, async (tx) => {
    const p = await ownedProblem(tx, user.id, id);
    if (!p.attemptsCount)
      throw new Error('Record a first attempt before starting the ladder.');
    await tx.dsaProblem.update({
      where: { id },
      data: startLadder(dayKey(now, user.timezone)),
    });
  });
}
/**
 * Mark revised: the open step is done and the next one waits on its own day (WI-094). The
 * step named by the form must still be the open one, so a double submit settles one step,
 * never two (WI-095).
 */
export async function markRevised(
  user: ScheduleUser,
  id: string,
  step?: number,
  now = new Date(),
) {
  const today = dayKey(now, user.timezone);
  return locked(user.id, async (tx) => {
    const stored = await ownedProblem(tx, user.id, id);
    // A step whose day has passed is missed, settled here under the lock (WI-154): it is
    // never marked revised late, and the open step is the one after it.
    const settled = settleLadder(stored, today);
    const p = settled ? { ...stored, ...settled } : stored;
    if (step !== undefined && p.revisionOutcomes.length !== step - 1)
      throw new Error(
        p.revisionOutcomes[step - 1] === 'missed' &&
          stored.revisionOutcomes.length < step
          ? `Revision ${step} was missed: its day has passed.`
          : p.revisionOutcomes.length >= step
            ? `Revision ${step} is already marked.`
            : 'That revision is not open yet.',
      );
    await tx.dsaProblem.update({
      where: { id },
      data: { ...settled, ...revisedData(p) },
    });
    return ladderState(
      await tx.dsaProblem.findUniqueOrThrow({ where: { id } }),
      today,
    );
  });
}
/**
 * Settles the steps whose day has passed as missed (WI-094), so nothing reads as overdue.
 * Run before Practice is read and before the revision reminder counts; writes only when a
 * step has lapsed, so a quiet day costs one read.
 */
export async function settleRevisionsIn(
  tx: Prisma.TransactionClient,
  userId: string,
  today: string,
) {
  const lapsed = await tx.dsaProblem.findMany({
    where: {
      userId,
      revisionStartedOn: { not: null },
      nextRevisionAt: { lt: new Date(today) },
    },
  });
  for (const p of lapsed) {
    const data = settleLadder(p, today);
    // Only the step it read (WI-145): this runs outside the owner lock on a read, so an
    // attempt recorded meanwhile, which moved the step, is never overwritten.
    if (data)
      await tx.dsaProblem.updateMany({
        where: { id: p.id, userId, nextRevisionAt: p.nextRevisionAt },
        data,
      });
  }
  return lapsed.length;
}
export const settleRevisions = (user: ScheduleUser, now = new Date()) =>
  settleRevisionsIn(db(), user.id, dayKey(now, user.timezone));
async function loadDsaSnapshot(user: ScheduleUser, now: Date) {
  await settleRevisions(user, now);
  const [problems, topics, current] = await Promise.all([
    db().dsaProblem.findMany({
      // A hidden problem (WI-060) leaves Practice, For today, drills and revisions.
      where: { userId: user.id, hiddenAt: null },
      include: { topic: true },
      orderBy: { title: 'asc' },
    }),
    db().dsaTopic.findMany({ orderBy: [{ ordering: 'asc' }, { name: 'asc' }] }),
    db().user.findUniqueOrThrow({
      where: { id: user.id },
      include: { currentDsaTopic: true },
    }),
  ]);
  return { problems, topics, currentTopic: current.currentDsaTopic };
}
/** Cached for a few seconds per owner; every write drops it (see src/server/memo.ts). */
export const dsaSnapshot = (user: ScheduleUser, now = new Date()) =>
  memo(user.id, 'dsa', () => loadDsaSnapshot(user, now));
