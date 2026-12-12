import 'server-only';
import { z } from 'zod';
import { db } from '@/server/db';
import { Prisma } from '@/generated/prisma/client';
import { locked, type ScheduleUser } from '@/server/lock';
import { cancelStartIn, execute } from '@/features/execution/service';
import { addNote } from '@/features/notes/service';
import { addPriority, removePriority } from '@/features/review/service';
import {
  answerUndoInput,
  followUpUndoInput,
  restoreFollowUp,
  restoreRoundStatus,
  roundStatusUndoInput,
  restoreStage,
  undoAnswer,
} from '@/features/jobs/service';
import { closedState, stages } from '@/features/jobs/domain';
import { setRestDay } from '@/features/nudges/service';
import { cardInput, keepCard } from '@/features/ai/service';
import { reopenProposal } from '@/features/agent/plans';
import { undoRequest } from '@/features/agent/requests';
import { deleteRoutine, saveBlock } from '@/features/schedule/editing';
import { removeMemory } from '@/features/agent/service';
import { keepLineIn } from '@/features/agent/memory-service';
import { followPractice } from '@/features/roadmap/follow';
import { itemReferencesInput, itemUrlInput } from '@/features/roadmap/domain';
import {
  removeWeekGoalIn,
  reopenFromItemIn,
  restoreRemovedGoal,
  setWeekGoalDone,
} from '@/features/week/service';
import { moveGoalBackIn, removeAddedGoalsIn } from '@/features/quicklog/goals';
import { removeLoggedWorkIn } from '@/features/quicklog/service';
import { plural } from '@/lib/copy';
import {
  removeOwnReminder,
  restoreOwnReminder,
} from '@/features/notifications/own-reminder';
import { UserError } from '@/lib/action-error';

/** A roadmap item's Practice roles (WI-147), as the schema has them. */
const practiceRoles = [
  'CONCEPT',
  'EXPLANATION',
  'EXERCISE',
  'QUESTION',
  'REVISION',
  'RESOURCE',
] as const;
import {
  deleteApplication,
  deleteBlockIn,
  deleteGoal,
  deleteRound,
  unhideProblem,
} from '@/features/deletes/service';

/**
 * Undo for destructive one-click actions (WI-011). Nothing is soft-deleted: an undo re-creates
 * the record from the payload the action handed back, always under the signed-in owner, so a
 * tampered payload can only ever create the owner's own data.
 */
const kinds = {
  'block-reset': z.object({ id: z.string().min(1) }),
  // WI-118: Rumi's cards that add a record are undone by removing it.
  'remove-application': z.object({ id: z.string().min(1) }),
  'remove-round': z.object({ id: z.string().min(1) }),
  'remove-goal': z.object({ id: z.string().min(1) }),
  // WI-162 (Part 7): the undo of Rumi's daily changes. Goals it added go while untouched.
  'remove-added-goals': z.object({
    goals: z
      .array(
        z.object({
          goalId: z.string().min(1),
          blockId: z.string().min(1).optional(),
          version: z.string().min(1).optional(),
        }),
      )
      .min(1)
      .max(7),
  }),
  // Done becomes Not done, on the day it was done (the existing path, WI-156's rules).
  'reopen-goal': z.object({ goalId: z.string().min(1) }),
  // A goal Rumi moved goes back to its day and its times to where they were.
  'move-goal-back': z.object({
    goalId: z.string().min(1),
    day: z.iso.date().nullable(),
    moved: z
      .array(
        z.object({
          id: z.string().min(1),
          day: z.iso.date(),
          endDay: z.iso.date(),
          startLocal: z.string().regex(/^\d{2}:\d{2}$/),
          endLocal: z.string().regex(/^\d{2}:\d{2}$/),
          version: z.string().min(1),
        }),
      )
      .max(20),
    closed: z
      .array(
        z.object({
          id: z.string().min(1),
          status: z.enum(['PLANNED', 'IN_PROGRESS']),
        }),
      )
      .max(20),
  }),
  // Work Rumi logged: its time and its session go, while nothing else was recorded on them.
  'remove-logged-work': z.object({
    blockId: z.string().min(1),
    sessionId: z.string().min(1),
  }),
  // WI-162 (Part 8): the owner's reminder goes while it waits, and comes back while its time
  // is still to come.
  'remove-reminder': z.object({ id: z.string().min(1) }),
  // WI-162 (Part 8.2): a routine Rumi added goes, with its goals nobody touched.
  'remove-routine': z.object({ id: z.string().min(1) }),
  'restore-reminder': z.object({
    words: z.string().min(1).max(200),
    at: z.iso.datetime(),
  }),
  // A Start Rumi made, cancelled within its minute (D18).
  'cancel-start': z.object({
    sessionId: z.string().min(1),
    made: z.boolean(),
    goalId: z.string().min(1).optional(),
    /** The time's status before the Start, when it was not Planned (a paused session). */
    status: z.enum(['PLANNED', 'IN_PROGRESS']).optional(),
  }),
  // WI-162 (audit J): a goal Rumi added goes again, while nobody started or changed it.
  'remove-added-block': z.object({
    id: z.string().min(1),
    version: z.string().min(1),
  }),
  // Let go of yesterday's blocks in one step (WI-059).
  'blocks-reset': z.object({
    ids: z.array(z.string().min(1)).min(1).max(50),
  }),
  // Deletes on every record (WI-060).
  'restore-prep-item': z.object({
    roundId: z.string().min(1),
    kind: z.enum(['PREP', 'GAP']),
    title: z.string().min(1).max(300),
    notes: z.string().max(2000).nullable().optional(),
    completed: z.boolean().optional(),
    learningTopicId: z.string().nullable().optional(),
    dsaProblemId: z.string().nullable().optional(),
    dsaTopicId: z.string().nullable().optional(),
  }),
  // WI-166: `restore-session` is gone. No screen issued it any more, and a payload from the
  // browser could put back any session, overlapping ones included; a deleted block's sessions
  // still come back with `restore-block`.
  // A deleted block comes back with its recorded time (WI-070).
  'restore-block': z.object({
    id: z.string().min(1),
    completedAt: z.iso.datetime().nullable().optional(),
    sessions: z
      .array(
        z.object({
          goalId: z.string().nullable().optional(),
          category: z.string().min(1).max(80),
          startedAt: z.iso.datetime(),
          endedAt: z.iso.datetime(),
          notes: z.string().max(1000).nullable().optional(),
          attemptIds: z.array(z.string().min(1)).max(200).optional(),
          activityIds: z.array(z.string().min(1)).max(200).optional(),
        }),
      )
      .max(100),
  }),
  'problem-unhide': z.object({ id: z.string().min(1) }),
  'restore-note': z.object({ body: z.string().min(1).max(500) }),
  // A note Rumi added (WI-102): undo removes it.
  'remove-note': z.object({ id: z.string().min(1) }),
  // "Rumi knows" (WI-100): a line removed comes back; a line Rumi kept goes.
  'remove-memory': z.object({ id: z.string().min(1) }),
  'restore-memory': z.object({
    text: z.string().min(1).max(200),
    kind: z.enum(['GOAL', 'HABIT', 'PREFERENCE', 'SITUATION']),
    source: z.enum(['OWNER', 'RUMI']),
    // A DATE label, checked (WI-145): an impossible day never reaches the database.
    expiresAt: z.iso.date().nullable().optional(),
  }),
  'reopen-note': z.object({ id: z.string().min(1) }),
  'restore-priority': z.object({
    weekStart: z.string(),
    title: z.string().min(1).max(160),
    category: z.string().max(60).nullable().optional(),
    goalId: z.string().max(60).nullable().optional(),
    target: z.number().int().min(1).max(1000).nullable().optional(),
    targetUnit: z.string().max(40).nullable().optional(),
  }),
  // WI-158 (ARCH-4): the whole row with its id, and what pointed at it. Older payloads (an
  // Undo still on a screen from before) carry only the first fields and still restore.
  'restore-roadmap-item': z.object({
    id: z
      .string()
      .regex(/^[A-Za-z0-9_-]{1,40}$/)
      .optional(),
    roadmapId: z.string().min(1),
    section: z.string().min(1).max(120),
    kind: z.enum(['CONCEPT', 'QUESTION']),
    title: z.string().min(1).max(200),
    notes: z.string().max(20000).nullable().optional(),
    // WI-167 (SEC-6): the form's own http(s) rule, as everywhere a link enters.
    url: itemUrlInput.nullable().optional(),
    slug: z.string().max(200).nullable().optional(),
    scope: z.string().max(8000).nullable().optional(),
    checkpoint: z.string().max(4000).nullable().optional(),
    priority: z.number().int().min(1).max(3).optional(),
    estimateMinutes: z.number().int().nullable().optional(),
    references: itemReferencesInput.nullable().optional(),
    sourceRef: z.string().max(200).nullable().optional(),
    nextRevisionAt: z.string().nullable().optional(),
    revisionStage: z.number().int().optional(),
    // WI-159: the ladder comes back with the item; a payload from before it has none.
    revisionStartedOn: z.iso.date().nullable().optional(),
    revisionOutcomes: z
      .array(z.enum(['done', '']))
      .max(3)
      .optional(),
    status: z.enum(['NOT_STARTED', 'IN_PROGRESS', 'DONE']),
    askedInInterview: z.boolean(),
    askedNote: z.string().max(200).nullable().optional(),
    ordering: z.number().int(),
    learningTopicId: z.string().nullable().optional(),
    dsaProblemId: z.string().nullable().optional(),
    dsaTopicId: z.string().nullable().optional(),
    practiceRole: z.enum(practiceRoles).nullable().optional(),
    completedAt: z.iso.datetime().nullable().optional(),
    lastRevisedAt: z.iso.datetime().nullable().optional(),
    createdAt: z.iso.datetime().nullable().optional(),
    weekGoalIds: z.array(z.string().min(1)).max(100).optional(),
    blockIds: z.array(z.string().min(1)).max(500).optional(),
    cards: z
      .array(
        z.object({
          question: z.string().min(1).max(300),
          change: z.string().max(160).nullable().optional(),
          points: z.array(z.string().max(220)).max(5),
          createdAt: z.iso.datetime().optional(),
        }),
      )
      .max(200)
      .optional(),
  }),
  /** A block just added: undo cancels it (the execution history stays append-only). */
  'cancel-block': z.object({ id: z.string().min(1) }),
  /** A priority just added: undo removes it. */
  'remove-priority': z.object({ id: z.string().min(1) }),
  /**
   * A stage change undone: the application goes back to the stage it left, and a close
   * brings back what it cancelled and cleared (WI-160).
   */
  /** How did it go? undone (WI-161): the result, the stage and the step as they were. */
  'restore-answer': answerUndoInput,
  'restore-stage': z.object({
    id: z.string().min(1),
    stage: z.enum(stages),
    closed: closedState.optional(),
  }),
  /** A job step's Done undone (WI-167): the step, its day and whose move it was, as they were. */
  'restore-follow-up': followUpUndoInput,
  // WI-168: "It was cancelled" or No-show taken back.
  'restore-round-status': roundStatusUndoInput,
  // WI-167 (T1-9): Goal's Remove brings the week goal back whole; the week checks the payload.
  'restore-week-goal': z.unknown(),
  /**
   * Reopen, Done or Revised undone: the item's status and revision schedule as they were, and
   * (WI-158, ARCH-12) the week's goals that Done finished open again.
   */
  'restore-roadmap-state': z.object({
    id: z.string().min(1),
    status: z.enum(['NOT_STARTED', 'IN_PROGRESS', 'DONE']),
    completedAt: z.string().nullable().optional(),
    nextRevisionAt: z.string().nullable().optional(),
    revisionStage: z.number().int().min(0),
    lastRevisedAt: z.iso.datetime().nullable().optional(),
    // WI-159: the ladder as it was (absent in a payload from before it: left as it is).
    revisionStartedOn: z.iso.date().nullable().optional(),
    revisionOutcomes: z
      .array(z.enum(['done', '']))
      .max(3)
      .optional(),
    weekGoalIds: z.array(z.string().min(1)).max(20).optional(),
  }),
  /** A rest day just marked (WI-028): undo makes it an ordinary day again. */
  'clear-rest-day': z.object({ day: z.iso.date() }),
  /** A kept card just removed (WI-031): undo keeps it again. */
  'restore-card': cardInput,
  // Rumi's cards (WI-103): a moved block goes back to its slot, a day's review is unsaved,
  // and a card's Undo runs the undo stored on the owner's own answer.
  'restore-block-slot': z.object({
    id: z.string().min(1),
    day: z.iso.date(),
    start: z.string().regex(/^\d{2}:\d{2}$/),
    end: z.string().regex(/^\d{2}:\d{2}$/),
    version: z.string().min(1),
  }),
  'unreview-day': z.object({
    day: z.iso.date(),
    checkInId: z.string().min(1),
  }),
  'undo-request': z.object({
    messageId: z.string().min(1),
    requestId: z.string().min(1),
  }),
  /** A Rumi plan just added (WI-041): undo cancels its blocks and reopens the card. */
  'cancel-blocks': z.object({
    // WI-162: a plan card holds six goals and the owner may add four more on it.
    ids: z.array(z.string().min(1)).min(1).max(10),
    messageId: z.string().min(1),
    proposalId: z.string().min(1),
  }),
} as const;
type UndoKind = keyof typeof kinds;
/** Whether Undo knows this kind (WI-162: every undo a Rumi tool declares must be one). */
export const knowsUndo = (kind: string): kind is UndoKind => kind in kinds;

/**
 * One finished session re-created for the owner, with the attempts and activities recorded
 * from it linked again, if still the owner's and unlinked.
 */
async function restoreSessionIn(
  tx: Prisma.TransactionClient,
  userId: string,
  taskId: string | null,
  p: {
    goalId?: string | null;
    category: string;
    startedAt: string;
    endedAt: string;
    notes?: string | null;
    attemptIds?: string[];
    activityIds?: string[];
  },
) {
  const goal = p.goalId
    ? await tx.goal.findFirst({ where: { id: p.goalId, userId } })
    : null;
  const session = await tx.actualSession.create({
    data: {
      userId,
      taskId,
      goalId: goal?.id ?? null,
      category: p.category,
      startedAt: new Date(p.startedAt),
      endedAt: new Date(p.endedAt),
      notes: p.notes ?? null,
    },
  });
  if (p.attemptIds?.length)
    await tx.dsaAttempt.updateMany({
      where: { id: { in: p.attemptIds }, userId, actualSessionId: null },
      data: { actualSessionId: session.id },
    });
  if (p.activityIds?.length)
    await tx.learningActivity.updateMany({
      where: { id: { in: p.activityIds }, userId, actualSessionId: null },
      data: { actualSessionId: session.id },
    });
}

type RestoredItem = z.infer<(typeof kinds)['restore-roadmap-item']>;
/**
 * A removed roadmap item comes back as it was (WI-158, ARCH-4), under the owner lock: with its
 * own id when the payload has one, every column, the week's goals and planned blocks that named
 * it linked again (only the owner's, only while they name nothing else), and its kept cards. A
 * second Undo finds it in place and changes nothing. Links come back only when they still point
 * at the owner's own records; a problem's item takes its status from Practice again.
 */
async function restoreItemIn(
  tx: Prisma.TransactionClient,
  user: ScheduleUser,
  p: RestoredItem,
) {
  const roadmap = await tx.roadmap.findFirst({
    where: { id: p.roadmapId, userId: user.id },
  });
  if (!roadmap) throw new Error('The roadmap no longer exists.');
  if (p.id) {
    const there = await tx.roadmapItem.findUnique({
      where: { id: p.id },
      select: { userId: true },
    });
    if (there && there.userId !== user.id) throw new Error('Nothing to undo.');
    if (there) return 'Item restored.';
  }
  // The same slug in the roadmap again (an import ran since): the item is there already.
  if (
    p.slug &&
    (await tx.roadmapItem.findUnique({
      where: { roadmapId_slug: { roadmapId: roadmap.id, slug: p.slug } },
      select: { id: true },
    }))
  )
    return 'Item restored.';
  const [topic, problem, dsaTopic] = await Promise.all([
    p.learningTopicId
      ? tx.learningTopic.findFirst({
          where: { id: p.learningTopicId, userId: user.id },
        })
      : null,
    p.dsaProblemId
      ? tx.dsaProblem.findFirst({
          where: { id: p.dsaProblemId, userId: user.id },
        })
      : null,
    p.dsaTopicId
      ? tx.dsaTopic.findFirst({ where: { id: p.dsaTopicId } })
      : null,
  ]);
  const restored = await tx.roadmapItem.create({
    data: {
      ...(p.id ? { id: p.id } : {}),
      userId: user.id,
      roadmapId: roadmap.id,
      section: p.section,
      kind: p.kind,
      title: p.title,
      notes: p.notes ?? null,
      url: p.url ?? null,
      slug: p.slug ?? null,
      scope: p.scope ?? null,
      checkpoint: p.checkpoint ?? null,
      priority: p.priority ?? 2,
      estimateMinutes: p.estimateMinutes ?? null,
      references:
        p.references == null
          ? Prisma.DbNull
          : (p.references as Prisma.InputJsonValue),
      sourceRef: p.sourceRef ?? null,
      nextRevisionAt: p.nextRevisionAt ? new Date(p.nextRevisionAt) : null,
      revisionStage: p.revisionStage ?? 0,
      lastRevisedAt: p.lastRevisedAt ? new Date(p.lastRevisedAt) : null,
      revisionStartedOn: p.revisionStartedOn
        ? new Date(p.revisionStartedOn)
        : null,
      revisionOutcomes: p.revisionOutcomes ?? [],
      status: p.status,
      // Its own done day; a payload from before WI-158 has none and takes now.
      completedAt:
        p.status !== 'DONE'
          ? null
          : p.completedAt
            ? new Date(p.completedAt)
            : new Date(),
      askedInInterview: p.askedInInterview,
      askedNote: p.askedNote ?? null,
      ordering: p.ordering,
      learningTopicId: topic?.id ?? null,
      dsaProblemId: problem?.id ?? null,
      dsaTopicId: dsaTopic?.id ?? null,
      practiceRole: p.practiceRole ?? null,
      ...(p.createdAt ? { createdAt: new Date(p.createdAt) } : {}),
    },
  });
  if (p.weekGoalIds?.length)
    await tx.weekGoal.updateMany({
      where: {
        id: { in: p.weekGoalIds },
        userId: user.id,
        roadmapItemId: null,
        dsaProblemId: null,
      },
      data: { roadmapItemId: restored.id },
    });
  if (p.blockIds?.length)
    await tx.timeBlock.updateMany({
      where: {
        id: { in: p.blockIds },
        dailyPlan: { userId: user.id },
        roadmapItemId: null,
        dsaProblemId: null,
        interviewRoundId: null,
      },
      data: { roadmapItemId: restored.id },
    });
  if (p.cards?.length)
    await tx.revisionCard.createMany({
      data: p.cards.map((c) => ({
        userId: user.id,
        roadmapItemId: restored.id,
        question: c.question,
        change: c.change ?? null,
        points: c.points,
        ...(c.createdAt ? { createdAt: new Date(c.createdAt) } : {}),
      })),
      skipDuplicates: true,
    });
  // A problem item takes its status from Practice again, not from the removed copy.
  if (problem) await followPractice(tx, user.id, { itemId: restored.id });
  return 'Item restored.';
}

export async function restore(
  user: ScheduleUser,
  kind: string,
  payload: unknown,
): Promise<string> {
  // Own keys only (WI-145): `toString` or `constructor` is not an undo kind.
  if (!Object.hasOwn(kinds, kind)) throw new Error('Nothing to undo.');
  const k = kind as UndoKind;
  switch (k) {
    case 'block-reset': {
      const { id } = kinds[k].parse(payload);
      await execute(user, id, 'reset');
      return 'Goal restored.';
    }
    case 'blocks-reset': {
      const { ids } = kinds[k].parse(payload);
      for (const id of ids) await execute(user, id, 'reset');
      return ids.length === 1
        ? 'Goal restored.'
        : `${ids.length} goals restored.`;
    }
    case 'restore-prep-item': {
      const p = kinds[k].parse(payload);
      const round = await db().interviewRound.findFirst({
        where: { id: p.roundId, userId: user.id },
      });
      if (!round) throw new Error('The interview no longer exists.');
      // Links come back only when they still point at the owner's own records.
      const own = async <T>(
        id: string | null | undefined,
        find: () => Promise<T | null>,
      ) => (id && (await find()) ? id : null);
      await db().interviewPrepItem.create({
        data: {
          userId: user.id,
          roundId: round.id,
          kind: p.kind,
          title: p.title,
          notes: p.notes ?? null,
          completed: p.completed ?? false,
          learningTopicId: await own(p.learningTopicId, () =>
            db().learningTopic.findFirst({
              where: { id: p.learningTopicId!, userId: user.id },
            }),
          ),
          dsaProblemId: await own(p.dsaProblemId, () =>
            db().dsaProblem.findFirst({
              where: { id: p.dsaProblemId!, userId: user.id },
            }),
          ),
          dsaTopicId: await own(p.dsaTopicId, () =>
            db().dsaTopic.findFirst({ where: { id: p.dsaTopicId! } }),
          ),
        },
      });
      return 'Prep item restored.';
    }
    case 'restore-block': {
      const p = kinds[k].parse(payload);
      // The block is planned again, then every part of its time comes back under one lock,
      // and a block that was done is done again (WI-070).
      await execute(user, p.id, 'reset');
      await locked(user.id, async (tx) => {
        const task = await tx.timeBlock.findFirst({
          where: { id: p.id, dailyPlan: { userId: user.id } },
        });
        if (!task) throw new Error('The goal no longer exists.');
        for (const session of p.sessions)
          await restoreSessionIn(tx, user.id, task.id, session);
        if (p.completedAt)
          await tx.timeBlock.update({
            where: { id: task.id },
            data: {
              status: 'COMPLETED',
              completedAt: new Date(p.completedAt),
            },
          });
      });
      return 'Goal restored.';
    }
    case 'problem-unhide': {
      await unhideProblem(user, kinds[k].parse(payload).id);
      return 'Problem shown again.';
    }
    case 'restore-note': {
      await addNote(user, kinds[k].parse(payload));
      return 'Note restored.';
    }
    case 'remove-memory': {
      await removeMemory(user, kinds[k].parse(payload).id);
      return 'Line removed.';
    }
    case 'restore-memory': {
      const p = kinds[k].parse(payload);
      await locked(user.id, (tx) =>
        keepLineIn(
          tx,
          user,
          {
            text: p.text,
            kind: p.kind,
            source: p.source,
            expiresAt: p.expiresAt ?? null,
          },
          new Date(),
        ),
      );
      return 'Line kept again.';
    }
    case 'remove-note': {
      const { id } = kinds[k].parse(payload);
      const { count } = await db().quickNote.deleteMany({
        where: { id, userId: user.id },
      });
      if (!count) throw new Error('This note is already gone.');
      return 'Note removed.';
    }
    case 'reopen-note': {
      const { id } = kinds[k].parse(payload);
      const { count } = await db().quickNote.updateMany({
        where: { id, userId: user.id },
        data: { doneAt: null },
      });
      if (!count) throw new Error('This note no longer exists.');
      return 'Note back on the list.';
    }
    case 'restore-priority': {
      const p = kinds[k].parse(payload);
      await addPriority(user, {
        weekStart: p.weekStart,
        title: p.title,
        category: p.category ?? '',
        goalId: p.goalId ?? '',
        target: p.target ?? '',
        targetUnit: p.targetUnit ?? '',
      });
      return 'Priority restored.';
    }
    case 'restore-roadmap-item': {
      const p = kinds[k].parse(payload);
      return locked(user.id, (tx) => restoreItemIn(tx, user, p));
    }
    case 'remove-added-block': {
      const p = kinds[k].parse(payload);
      await locked(user.id, async (tx) => {
        const b = await tx.timeBlock.findFirst({
          where: { id: p.id, dailyPlan: { userId: user.id } },
          select: {
            status: true,
            updatedAt: true,
            _count: { select: { sessions: true } },
          },
        });
        if (!b || b.status === 'CANCELLED')
          throw new UserError('This goal is already gone.');
        if (
          b.status !== 'PLANNED' ||
          b._count.sessions ||
          b.updatedAt.toISOString() !== p.version
        )
          throw new UserError(
            'This goal was started or changed since, so Undo leaves it. Remove it on Home if you want it gone.',
          );
        // The row's own Remove: the goal leaves Home and Goal, never a struck "Cancelled" row.
        await deleteBlockIn(tx, user, p.id);
      });
      return 'Goal removed.';
    }
    case 'cancel-block': {
      const { id } = kinds[k].parse(payload);
      await execute(user, id, 'cancel');
      return 'Goal cancelled.';
    }
    case 'remove-priority': {
      const { id } = kinds[k].parse(payload);
      await removePriority(user, id);
      return 'Priority removed.';
    }
    case 'restore-answer': {
      await undoAnswer(user, kinds[k].parse(payload));
      return 'Result undone.';
    }
    case 'restore-stage': {
      await restoreStage(user, kinds[k].parse(payload));
      return 'Stage restored.';
    }
    case 'restore-week-goal': {
      await restoreRemovedGoal(user, payload);
      return 'Goal restored.';
    }
    case 'restore-round-status': {
      await restoreRoundStatus(user, kinds[k].parse(payload));
      return 'Interview back on.';
    }
    case 'restore-follow-up': {
      await restoreFollowUp(user, kinds[k].parse(payload));
      return 'Step restored.';
    }
    case 'restore-roadmap-state': {
      const p = kinds[k].parse(payload);
      await locked(user.id, async (tx) => {
        const item = await tx.roadmapItem.findFirst({
          where: { id: p.id, userId: user.id },
        });
        if (!item) throw new Error('The item no longer exists.');
        // A problem's item takes its status from Practice (ADR-025): no Undo writes it.
        if (item.dsaProblemId)
          throw new UserError(
            'This item follows Practice. Record an attempt on the problem instead.',
          );
        await tx.roadmapItem.update({
          where: { id: item.id },
          data: {
            status: p.status,
            completedAt: p.completedAt ? new Date(p.completedAt) : null,
            nextRevisionAt: p.nextRevisionAt
              ? new Date(p.nextRevisionAt)
              : null,
            revisionStage: p.revisionStage,
            ...(p.lastRevisedAt === undefined
              ? {}
              : {
                  lastRevisedAt: p.lastRevisedAt
                    ? new Date(p.lastRevisedAt)
                    : null,
                }),
            ...(p.revisionStartedOn === undefined
              ? {}
              : {
                  revisionStartedOn: p.revisionStartedOn
                    ? new Date(p.revisionStartedOn)
                    : null,
                  revisionOutcomes: p.revisionOutcomes ?? [],
                }),
          },
        });
        // The Done being undone finished this week's goal for the item: it opens again on the
        // day it was finished (WI-156's rule), else it stays done.
        if (p.status !== 'DONE' && p.weekGoalIds?.length)
          await reopenFromItemIn(tx, user, item.id, p.weekGoalIds, new Date());
      });
      return 'Item restored with its revision schedule.';
    }
    case 'clear-rest-day': {
      const { day } = kinds[k].parse(payload);
      await setRestDay(user, day, false);
      return 'Not a rest day any more.';
    }
    case 'restore-card': {
      await keepCard(user, kinds[k].parse(payload));
      return 'Card kept again.';
    }
    case 'restore-block-slot': {
      const p = kinds[k].parse(payload);
      const b = await db().timeBlock.findFirst({
        where: { id: p.id, dailyPlan: { userId: user.id } },
      });
      if (!b) throw new Error('This goal is no longer on your plan.');
      if (b.updatedAt.toISOString() !== p.version)
        throw new Error('This goal changed since; nothing was moved back.');
      await saveBlock(
        user,
        {
          id: b.id,
          title: b.title,
          category: b.category,
          description: b.description ?? '',
          goalId: b.goalId ?? '',
          priority: b.priority,
          day: p.day,
          endDay: p.day,
          startLocal: p.start,
          endLocal: p.end,
        },
        // Undo puts the goal back where it was, beside whatever was there with it: an overlap
        // never stops it (2026-12-07, found when a goal moved off a busy slot couldn't come back).
        true,
        p.version,
      );
      return 'Goal back in its slot.';
    }
    case 'unreview-day': {
      const p = kinds[k].parse(payload);
      await locked(user.id, async (tx) => {
        const { count } = await tx.dailyCheckIn.deleteMany({
          where: { id: p.checkInId, userId: user.id },
        });
        if (!count) throw new Error('This review is already gone.');
        await tx.dailyPlan.updateMany({
          where: { userId: user.id, date: new Date(p.day) },
          data: { reviewedAt: null },
        });
      });
      return 'Review removed.';
    }
    case 'undo-request': {
      const p = kinds[k].parse(payload);
      return undoRequest(user, p.messageId, p.requestId, (kind, inner) =>
        restore(user, kind, inner),
      );
    }
    case 'cancel-blocks': {
      const p = kinds[k].parse(payload);
      for (const id of p.ids) await execute(user, id, 'cancel');
      await reopenProposal(user, p.messageId, p.proposalId);
      return p.ids.length === 1 ? 'Goal cancelled.' : 'Goals cancelled.';
    }
    case 'remove-application': {
      await deleteApplication(user, kinds[k].parse(payload).id);
      return 'Application removed.';
    }
    case 'remove-round': {
      await deleteRound(user, kinds[k].parse(payload).id);
      return 'Interview removed.';
    }
    case 'remove-goal': {
      await deleteGoal(user, kinds[k].parse(payload).id);
      return 'Goal removed.';
    }
    case 'remove-added-goals': {
      const { goals } = kinds[k].parse(payload);
      const { removed, kept } = await locked(user.id, (tx) =>
        removeAddedGoalsIn(tx, user, goals, new Date()),
      );
      return kept
        ? `${plural(removed, 'goal')} removed. ${plural(kept, 'goal')} started or changed since, so ${kept === 1 ? 'it stays' : 'they stay'}.`
        : removed === 1
          ? 'Goal removed.'
          : `${removed} goals removed.`;
    }
    case 'reopen-goal': {
      await setWeekGoalDone(user, kinds[k].parse(payload).goalId, false);
      return 'Not done.';
    }
    case 'move-goal-back': {
      const p = kinds[k].parse(payload);
      await locked(user.id, (tx) => moveGoalBackIn(tx, user, p));
      return 'Moved back.';
    }
    case 'remove-logged-work': {
      const p = kinds[k].parse(payload);
      await locked(user.id, (tx) => removeLoggedWorkIn(tx, user, p));
      return 'Logged time removed.';
    }
    case 'remove-routine': {
      const gone = await deleteRoutine(user, kinds[k].parse(payload).id);
      return gone.cancelled
        ? `Routine removed, with ${plural(gone.cancelled, 'goal')}.`
        : 'Routine removed.';
    }
    case 'remove-reminder': {
      await removeOwnReminder(user, kinds[k].parse(payload).id, new Date());
      return 'Reminder removed.';
    }
    case 'restore-reminder': {
      await restoreOwnReminder(user, kinds[k].parse(payload), new Date());
      return 'Reminder back.';
    }
    case 'cancel-start': {
      const p = kinds[k].parse(payload);
      const now = new Date();
      await locked(user.id, async (tx) => {
        await cancelStartIn(tx, user, p, now);
        // The goal Start made for it goes too, as if it never was.
        if (p.goalId) await removeWeekGoalIn(tx, user, p.goalId, now);
      });
      return 'Cancelled.';
    }
  }
}
