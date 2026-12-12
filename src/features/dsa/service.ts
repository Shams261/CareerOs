import 'server-only';
import { memo } from '@/server/memo';
import { z } from 'zod';
import { db } from '@/server/db';
import { locked, type ScheduleUser } from '@/server/lock';
import { resourceUrl } from '@/lib/validation';
import { dayKey } from '@/lib/time';
import {
  attemptInput,
  ladderState,
  SESSION_FOR_SELECT,
  sessionServes,
  startLadder,
  withStep,
} from './domain';
import { followPractice } from '@/features/roadmap/follow';
import { fulfilFromAttemptIn } from '@/features/week/service';
import type { Prisma } from '@/generated/prisma/client';
import { UserError } from '@/lib/action-error';
import { patternMeta, PHASES, type Phase } from './manifest';
import { markKey } from './workspace';
/** A phase from a form or a caller (WI-168): one of the three, else none. */
const phaseOf = (raw: unknown): Phase | null =>
  (PHASES as readonly unknown[]).includes(raw) ? (raw as Phase) : null;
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
    // The form names no phase: the pattern's phase is where it is worked (WI-168).
    if (current)
      await tx.user.update({
        where: { id: user.id },
        data: { currentDsaTopicId: topic.id, currentDsaPhase: null },
      });
    else
      await tx.user.updateMany({
        where: { id: user.id, currentDsaTopicId: topic.id },
        data: { currentDsaTopicId: null, currentDsaPhase: null },
      });
    return topic;
  });
}
/**
 * One click from the Topics list; the same rule as the form's "Current topic" box. Start on a
 * pattern's row names its phase (WI-168): the current study is that pattern in that phase. No
 * phase: the phase where the pattern is worked.
 */
export async function setCurrentTopic(
  user: ScheduleUser,
  topicId: string,
  /** A phase's name, as a form sends it; anything else is none. */
  phase: string | null = null,
) {
  const inPhase = phaseOf(phase);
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
      data: { currentDsaTopicId: topic.id, currentDsaPhase: inPhase },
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
      // "What I learned" is the problem page's own box (WI-155): absent leaves it as it is.
      notes: z.string().trim().max(2000).nullable().optional(),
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
  // The ladder (ADR-038, WI-155): the first attempt starts it, its three days fixed from that
  // day; a later attempt neither restarts nor moves it, and never completes a step (only the
  // owner does, on the problem page). The confidence sets no date.
  await tx.dsaProblem.update({
    where: { id: problem.id },
    data: {
      confidence: input.confidenceAfter,
      lastAttemptedAt: now,
      attemptsCount: { increment: 1 },
      ...(problem.revisionStartedOn
        ? {}
        : startLadder(dayKey(now, user.timezone))),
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
/**
 * A revision step marked Completed or Not completed by the owner (ADR-038, WI-155): any step, in
 * any order, and back again. It records no attempt and counts for nothing else.
 */
export async function setRevisionStep(
  user: ScheduleUser,
  id: string,
  step: number,
  done: boolean,
  now = new Date(),
) {
  return locked(user.id, async (tx) => {
    const p = await ownedProblem(tx, user.id, id);
    if (!p.attemptsCount || !p.revisionStartedOn)
      throw new UserError('Revision dates start when you solve it.');
    await tx.dsaProblem.update({
      where: { id: p.id },
      data: withStep(p, step, done),
    });
    return ladderState(
      await tx.dsaProblem.findUniqueOrThrow({ where: { id: p.id } }),
      dayKey(now, user.timezone),
    );
  });
}
/** "What I learned" on a problem (WI-155): the problem's own notes, in the owner's words. */
export async function saveProblemNotes(
  user: ScheduleUser,
  id: string,
  notes: string,
) {
  const text = z.string().trim().max(2000).parse(notes);
  return locked(user.id, async (tx) => {
    const p = await ownedProblem(tx, user.id, id);
    await tx.dsaProblem.update({
      where: { id: p.id },
      data: { notes: text || null },
    });
  });
}
/**
 * A pattern marked done, or Not done again (WI-155): the owner's mark on the pattern only.
 * It changes no problem, attempt or lesson; the topics are shared, so the mark is the owner's
 * own row. Since WI-168 the mark names the phase of the row pressed (a workspace without
 * phases keeps it under Essentials); the pattern's other phases keep theirs.
 */
export async function setPatternComplete(
  user: ScheduleUser,
  topicId: string,
  complete: boolean,
  /** A phase's name, as a form sends it; anything else is none. */
  phase: string | null = null,
) {
  const stored = phaseOf(phase) ?? 'ESSENTIALS';
  return locked(user.id, async (tx) => {
    const topic = await tx.dsaTopic.findUnique({ where: { id: topicId } });
    if (!topic) throw new Error('Topic not found.');
    const key = { userId: user.id, topicId: topic.id, phase: stored };
    if (complete)
      await tx.patternCompletion.upsert({
        where: { userId_topicId_phase: key },
        create: key,
        update: {},
      });
    else await tx.patternCompletion.deleteMany({ where: key });
    return topic;
  });
}
async function loadDsaSnapshot(user: ScheduleUser) {
  const [problems, topics, current, completions] = await Promise.all([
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
    db().patternCompletion.findMany({
      where: { userId: user.id },
      select: { topicId: true, phase: true },
    }),
  ]);
  return {
    problems,
    topics,
    currentTopic: current.currentDsaTopic,
    /** The phase the owner pressed Start in (WI-168); null: where the pattern is worked. */
    currentPhase: current.currentDsaTopic ? current.currentDsaPhase : null,
    /** The patterns the owner marked done (WI-155), by pattern and phase (`markKey`, WI-168). */
    completed: new Set(completions.map((c) => markKey(c.topicId, c.phase))),
  };
}
/** Cached for a few seconds per owner; every write drops it (see src/server/memo.ts). */
export const dsaSnapshot = (user: ScheduleUser) =>
  memo(user.id, 'dsa', () => loadDsaSnapshot(user));
