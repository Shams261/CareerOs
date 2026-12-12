import 'server-only';
import { randomUUID } from 'node:crypto';
import { DUPLICATE_TOKEN, ownedApplication, replayed, type Tx } from './owned';
import { cancelRoundBlock, renameScheduleBlock } from './round-blocks';
import { clearJobReminders, jobReminderPrefix } from './reminders';
import { STAGE_UNDO_NOTES, type StageUndoNote } from './funnel';
import { z } from 'zod';
import { locked, type ScheduleUser } from '@/server/lock';
import { PreviewRequired } from '@/features/schedule/editing';
import { UserError } from '@/lib/action-error';
import { dayKey, weekdayDate } from '@/lib/time';
import { localTime } from '@/lib/validation';
import {
  calendarDate,
  closedState,
  followUpVersion,
  isOpen,
  owners,
  stages,
  type ClosedState,
  detailsInput,
  duplicateKey,
  followUpDoneInput,
  followUpInput,
  noteInput,
  quickAddInput,
  scheduleBlockTitle,
  stageInput,
} from './domain';

/** Applications: create, details, stage, the next action, notes and reminders (WI-132). */
export async function createApplication(
  user: ScheduleUser,
  raw: unknown,
  now = new Date(),
) {
  const input = quickAddInput.parse(raw);
  return locked(user.id, (tx) => createApplicationIn(tx, user, input, now));
}

/** An application added inside the caller's owner lock (WI-118: Rumi's card). */
export async function createApplicationIn(
  tx: Tx,
  user: ScheduleUser,
  input: z.infer<typeof quickAddInput>,
  now = new Date(),
) {
  const prior = await replayed(tx, user.id, input.requestId);
  if (prior)
    return tx.jobApplication.findUniqueOrThrow({
      where: { id: prior.applicationId },
    });
  const key = duplicateKey(input);
  const similar = (
    await tx.jobApplication.findMany({
      where: {
        userId: user.id,
        company: { equals: input.company, mode: 'insensitive' },
      },
    })
  ).filter((a) => duplicateKey(a) === key);
  // Legitimate repeat applications are allowed after an explicit confirmation.
  if (similar.length && input.token !== DUPLICATE_TOKEN)
    throw new PreviewRequired(
      DUPLICATE_TOKEN,
      similar.map(
        (a) =>
          `${a.company} — ${a.role} already exists (${a.stage.toLowerCase().replaceAll('_', ' ')}${a.appliedAt ? `, applied ${weekdayDate(calendarDate(a.appliedAt))}` : ''}). Confirm to add another.`,
      ),
    );
  const appliedAt =
    input.stage === 'SAVED'
      ? null
      : new Date(input.appliedAt ?? dayKey(now, user.timezone));
  const app = await tx.jobApplication.create({
    data: {
      userId: user.id,
      company: input.company,
      role: input.role,
      jobUrl: input.jobUrl ?? null,
      source: input.source,
      stage: input.stage,
      appliedAt,
    },
  });
  await tx.jobActivity.create({
    data: {
      userId: user.id,
      applicationId: app.id,
      type: 'CREATED',
      occurredAt: now,
      toStage: input.stage,
      requestId: input.requestId,
    },
  });
  return app;
}

export async function updateDetails(user: ScheduleUser, raw: unknown) {
  const { id, appliedAt, jobUrl, ...data } = detailsInput.parse(raw);
  return locked(user.id, async (tx) => {
    const before = await ownedApplication(tx, user.id, id);
    const updated = await tx.jobApplication.update({
      where: { id },
      data: {
        ...data,
        jobUrl: jobUrl ?? null,
        appliedAt: appliedAt ? new Date(appliedAt) : null,
      },
    });
    if (before.company !== updated.company) {
      const rounds = await tx.interviewRound.findMany({
        where: { applicationId: id, userId: user.id },
        select: { id: true, title: true },
      });
      for (const r of rounds)
        await renameScheduleBlock(
          tx,
          user,
          r.id,
          scheduleBlockTitle(before.company, r.title),
          scheduleBlockTitle(updated.company, r.title),
        );
    }
    return updated;
  });
}

export type StageApp = {
  id: string;
  stage: string;
  appliedAt: Date | null;
  nextAction: string | null;
  nextActionDate: Date | null;
  actionOwner: 'ME' | 'COMPANY' | 'NONE';
};

/**
 * Closing an application (WI-160, ARCH-2), inside the stage change's transaction: its
 * interviews still to come are cancelled, each with one result in the history, and their
 * blocks leave the plan, so Home, Goal, Google and Rumi's reminders stop showing them; its
 * next action is cleared, and its reminders leave the bell. Returns what it changed, for Undo.
 */
async function closeApplicationIn(
  tx: Tx,
  user: ScheduleUser,
  app: StageApp,
  now: Date,
): Promise<ClosedState> {
  const rounds = await tx.interviewRound.findMany({
    where: { applicationId: app.id, userId: user.id },
    select: { id: true, title: true, status: true, scheduledStart: true },
    orderBy: [{ scheduledStart: 'asc' }, { id: 'asc' }],
  });
  const cancelled: ClosedState['rounds'] = [];
  for (const r of rounds) {
    if (r.status !== 'SCHEDULED' || r.scheduledStart <= now) continue;
    // A running session on its block refuses the whole close (WI-145).
    const blockId = await cancelRoundBlock(tx, user, r.id);
    await tx.interviewRound.update({
      where: { id: r.id },
      data: { status: 'CANCELLED', completedAt: null },
    });
    await tx.jobActivity.create({
      data: {
        userId: user.id,
        applicationId: app.id,
        interviewRoundId: r.id,
        type: 'INTERVIEW_RESULT',
        occurredAt: now,
        note: `${r.title}: cancelled`,
      },
    });
    cancelled.push({ id: r.id, blockId });
  }
  const reminders = await clearJobReminders(
    tx,
    user.id,
    { applications: [app.id], rounds: rounds.map((r) => r.id) },
    now,
  );
  return {
    nextAction: app.nextAction,
    nextActionDate: app.nextActionDate
      ? calendarDate(app.nextActionDate)
      : null,
    actionOwner: app.actionOwner,
    rounds: cancelled,
    reminders,
  };
}

export async function moveStage(
  tx: Tx,
  user: ScheduleUser,
  app: StageApp,
  stage: z.infer<typeof stageInput>['stage'],
  now: Date,
  note: string | null,
  requestId: string | null,
  interviewRoundId: string | null = null,
) {
  if (app.stage === stage)
    throw new Error('The application is already in that stage.');
  // Leaving SAVED records the owner-local application date if none was entered.
  const appliedAt =
    !app.appliedAt && stage !== 'SAVED' && app.stage === 'SAVED'
      ? new Date(dayKey(now, user.timezone))
      : undefined;
  const closed =
    isOpen(app.stage) && !isOpen(stage)
      ? await closeApplicationIn(tx, user, app, now)
      : null;
  await tx.jobApplication.update({
    where: { id: app.id },
    data: {
      stage,
      ...(appliedAt ? { appliedAt } : {}),
      ...(closed
        ? { nextAction: null, nextActionDate: null, actionOwner: 'NONE' }
        : {}),
    },
  });
  const activity = await tx.jobActivity.create({
    data: {
      userId: user.id,
      applicationId: app.id,
      type: 'STAGE_CHANGED',
      occurredAt: now,
      fromStage: app.stage as typeof stage,
      toStage: stage,
      note,
      requestId,
      interviewRoundId,
    },
  });
  return { ...activity, closed };
}

/** A stage change's Undo (WI-160): the stage it left, and what a close changed. */
export const stageUndo = (
  id: string,
  stage: string,
  moved: { closed?: ClosedState | null },
) => ({
  kind: 'restore-stage' as const,
  payload: { id, stage, ...(moved.closed ? { closed: moved.closed } : {}) },
});

const restoreInput = z.object({
  id: z.string().min(1),
  stage: z.enum(stages),
  closed: closedState.optional(),
});

/**
 * Undo of a stage change: the application goes back to the stage it left, one more entry in
 * its history. When the change closed it (WI-160), the same step brings back what the close
 * changed: its cancelled interviews (each one more entry), their blocks, its next action
 * unless a new one was set since, and its reminders.
 */
export async function restoreStage(
  user: ScheduleUser,
  raw: unknown,
  now = new Date(),
) {
  const p = restoreInput.parse(raw);
  return locked(user.id, async (tx) => {
    const app = await ownedApplication(tx, user.id, p.id);
    await restoreStageIn(tx, user, app, p, now, STAGE_UNDO_NOTES[0]);
  });
}

/**
 * `restoreStage` inside the caller's owner lock (WI-161: How did it go?'s Undo moves the stage
 * back the same way): the stage it left, then what a close changed.
 */
export async function restoreStageIn(
  tx: Tx,
  user: ScheduleUser,
  app: StageApp,
  p: { stage: (typeof stages)[number]; closed?: ClosedState },
  now: Date,
  note: StageUndoNote,
) {
  {
    await moveStage(tx, user, app, p.stage, now, note, randomUUID());
    const closed = p.closed;
    if (!closed || !isOpen(p.stage)) return;
    for (const r of closed.rounds) {
      const round = await tx.interviewRound.findFirst({
        where: {
          id: r.id,
          userId: user.id,
          applicationId: app.id,
          status: 'CANCELLED',
        },
        select: { id: true, title: true, scheduledStart: true },
      });
      if (!round) continue;
      await tx.interviewRound.update({
        where: { id: round.id },
        data: { status: 'SCHEDULED' },
      });
      await tx.jobActivity.create({
        data: {
          userId: user.id,
          applicationId: app.id,
          interviewRoundId: round.id,
          type: 'INTERVIEW_SCHEDULED',
          occurredAt: now,
          newStart: round.scheduledStart,
          note: round.title,
        },
      });
      if (r.blockId)
        await tx.timeBlock.updateMany({
          where: {
            id: r.blockId,
            interviewRoundId: round.id,
            dailyPlan: { userId: user.id },
            status: 'CANCELLED',
            skipReason: null,
          },
          data: { status: 'PLANNED' },
        });
    }
    if (!app.nextAction && !app.nextActionDate && app.actionOwner === 'NONE')
      await tx.jobApplication.update({
        where: { id: app.id },
        data: {
          nextAction: closed.nextAction,
          nextActionDate: closed.nextActionDate
            ? new Date(closed.nextActionDate)
            : null,
          actionOwner: closed.actionOwner,
        },
      });
    if (closed.reminders.length)
      await tx.notificationLog.updateMany({
        where: {
          id: { in: closed.reminders },
          userId: user.id,
          type: { in: ['INTERVIEW', 'JOB_FOLLOW_UP'] },
        },
        data: { readAt: null },
      });
  }
}

export async function changeStage(
  user: ScheduleUser,
  raw: unknown,
  now = new Date(),
) {
  return locked(user.id, (tx) => changeStageIn(tx, user, raw, now));
}

/** `changeStage` inside a transaction that holds the owner lock (Rumi's cards, WI-103). */
export async function changeStageIn(
  tx: Tx,
  user: ScheduleUser,
  raw: unknown,
  now = new Date(),
) {
  const input = stageInput.parse(raw);
  const app = await ownedApplication(tx, user.id, input.id);
  const prior = await replayed(tx, user.id, input.requestId, app.id);
  // A replay changed nothing more: its Undo is the stage alone.
  if (prior) return { ...prior, closed: null };
  return moveStage(
    tx,
    user,
    app,
    input.stage,
    now,
    input.note,
    input.requestId,
  );
}

/** A next action as its history entry says it: day first, in the page's words (WI-160). */
export const followUpNote = (
  nextAction: string | null,
  date: string | null,
  owner: string,
) =>
  [
    nextAction ?? 'No next action',
    date ? `due ${weekdayDate(date)}` : null,
    owner === 'COMPANY' ? 'their move' : owner === 'ME' ? 'your move' : null,
  ]
    .filter(Boolean)
    .join(' · ');

export async function setFollowUp(
  user: ScheduleUser,
  raw: unknown,
  now = new Date(),
) {
  const input = followUpInput.parse(raw);
  return locked(user.id, async (tx) => {
    const app = await ownedApplication(tx, user.id, input.id);
    const data = {
      nextAction: input.nextAction,
      nextActionDate: input.nextActionDate
        ? new Date(input.nextActionDate)
        : null,
      actionOwner: input.actionOwner,
    };
    const changed =
      app.nextAction !== data.nextAction ||
      app.actionOwner !== data.actionOwner ||
      +(app.nextActionDate ?? 0) !== +(data.nextActionDate ?? 0);
    if (!changed) return app;
    await tx.jobActivity.create({
      data: {
        userId: user.id,
        applicationId: app.id,
        type: 'FOLLOW_UP_SET',
        occurredAt: now,
        note: followUpNote(
          data.nextAction,
          input.nextActionDate ?? null,
          data.actionOwner,
        ),
      },
    });
    // The reminder about the old next action leaves the bell (ARCH-3).
    await clearJobReminders(tx, user.id, { applications: [app.id] }, now);
    return tx.jobApplication.update({ where: { id: app.id }, data });
  });
}

/** Completes the current next action and optionally sets the following one in one transaction. */
export async function completeFollowUp(
  user: ScheduleUser,
  raw: unknown,
  now = new Date(),
) {
  const input = followUpDoneInput.parse(raw);
  return locked(user.id, async (tx) => {
    const app = await ownedApplication(tx, user.id, input.id);
    const prior = await replayed(tx, user.id, input.requestId, app.id);
    if (prior) return prior;
    if (!app.nextAction && !app.nextActionDate)
      throw new Error('There is no next action to complete.');
    // WI-160 (ARCH-11): Done completes the next action the page showed, never a newer one
    // set since in another tab or by Rumi.
    if (input.version !== undefined && input.version !== followUpVersion(app))
      throw new UserError(
        'The next action changed since this page opened. Reload to see it.',
      );
    const before = {
      nextAction: app.nextAction,
      nextActionDate: app.nextActionDate
        ? calendarDate(app.nextActionDate)
        : null,
      actionOwner: app.actionOwner,
    };
    const done = await tx.jobActivity.create({
      data: {
        userId: user.id,
        applicationId: app.id,
        type: 'FOLLOW_UP_DONE',
        occurredAt: now,
        note: [app.nextAction ?? 'Follow-up', input.note]
          .filter(Boolean)
          .join(' — '),
        requestId: input.requestId,
      },
    });
    const after = await tx.jobApplication.update({
      where: { id: app.id },
      data: {
        nextAction: input.nextAction,
        nextActionDate: input.nextActionDate
          ? new Date(input.nextActionDate)
          : null,
        actionOwner: input.actionOwner,
      },
    });
    const reminders = await clearJobReminders(
      tx,
      user.id,
      { applications: [app.id] },
      now,
    );
    // WI-167 (T2-11): Done has an Undo, the step as it was (a replay above has none).
    const payload: FollowUpUndo = {
      id: app.id,
      before,
      after: followUpVersion(after),
      reminders,
    };
    return {
      ...done,
      undo: { kind: 'restore-follow-up' as const, payload },
    };
  });
}

/** What Done on a next step changed (WI-167, T2-11), carried by its Undo. */
export const followUpUndoInput = z.object({
  id: z.string().min(1),
  /** The step Done completed: its words, its day and whose move it was. */
  before: z.object({
    nextAction: z.string().max(2000).nullable(),
    nextActionDate: z.iso.date().nullable(),
    actionOwner: z.enum(owners),
  }),
  /** The step Done left (`followUpVersion`): Undo refuses once it changed. */
  after: z.string().max(2400),
  /** The reminders about the step that Done marked read. */
  reminders: z.array(z.string().min(1)).max(500),
});
type FollowUpUndo = z.infer<typeof followUpUndoInput>;

/**
 * Undo of Done on a next step (WI-167, T2-11): the step comes back as it was (its words, its
 * day, whose move), with one more history entry, and its reminders return to the bell. It
 * runs under the owner lock and only while the application is open and its step is still the
 * one Done left, so it runs once and never overwrites a step set since.
 */
export async function restoreFollowUp(
  user: ScheduleUser,
  raw: unknown,
  now = new Date(),
) {
  const p = followUpUndoInput.parse(raw);
  return locked(user.id, async (tx) => {
    const app = await ownedApplication(tx, user.id, p.id);
    if (!isOpen(app.stage))
      throw new UserError('The application was closed since. Nothing undone.');
    if (followUpVersion(app) !== p.after)
      throw new UserError('The next step changed since. Nothing undone.');
    // A reminder queued about the step Done left goes, as when any step changes.
    await clearJobReminders(tx, user.id, { applications: [app.id] }, now);
    await tx.jobActivity.create({
      data: {
        userId: user.id,
        applicationId: app.id,
        type: 'FOLLOW_UP_SET',
        occurredAt: now,
        note: `Done undone: ${followUpNote(
          p.before.nextAction,
          p.before.nextActionDate,
          p.before.actionOwner,
        )}`,
      },
    });
    if (p.reminders.length)
      await tx.notificationLog.updateMany({
        where: {
          id: { in: p.reminders },
          userId: user.id,
          type: 'JOB_FOLLOW_UP',
          dedupeKey: {
            startsWith: jobReminderPrefix(user.id, 'JOB_FOLLOW_UP', app.id),
          },
        },
        data: { readAt: null },
      });
    return tx.jobApplication.update({
      where: { id: app.id },
      data: {
        nextAction: p.before.nextAction,
        nextActionDate: p.before.nextActionDate
          ? new Date(p.before.nextActionDate)
          : null,
        actionOwner: p.before.actionOwner,
      },
    });
  });
}

export async function addJobNote(
  user: ScheduleUser,
  raw: unknown,
  now = new Date(),
) {
  const input = noteInput.parse(raw);
  return locked(user.id, async (tx) => {
    const app = await ownedApplication(tx, user.id, input.id);
    const prior = await replayed(tx, user.id, input.requestId, app.id);
    if (prior) return prior;
    return tx.jobActivity.create({
      data: {
        userId: user.id,
        applicationId: app.id,
        type: 'NOTE',
        occurredAt: now,
        note: input.note,
        requestId: input.requestId,
      },
    });
  });
}

export async function saveJobReminders(user: ScheduleUser, raw: unknown) {
  // WI-165: each value may come alone (a row's switch, the panel's times). What is not sent
  // is read inside the lock and kept, so a switch never puts an old time back.
  const input = z
    .object({
      followUpEnabled: z.boolean().optional(),
      followUpTime: localTime.optional(),
      interviewEnabled: z.boolean().optional(),
      interviewOffset: z.coerce.number().int().min(10).max(240).optional(),
    })
    .parse(raw);
  return locked(user.id, async (tx) => {
    const kept = await tx.notificationPreference.findMany({
      where: { userId: user.id, type: { in: ['JOB_FOLLOW_UP', 'INTERVIEW'] } },
      select: {
        type: true,
        enabled: true,
        preferredTime: true,
        offsetMinutes: true,
      },
    });
    const followUp = kept.find((k) => k.type === 'JOB_FOLLOW_UP');
    const interview = kept.find((k) => k.type === 'INTERVIEW');
    for (const [type, data] of [
      [
        'JOB_FOLLOW_UP',
        {
          enabled: input.followUpEnabled ?? followUp?.enabled ?? false,
          preferredTime:
            input.followUpTime ?? followUp?.preferredTime ?? '09:00',
        },
      ],
      [
        'INTERVIEW',
        {
          enabled: input.interviewEnabled ?? interview?.enabled ?? false,
          offsetMinutes:
            input.interviewOffset ?? interview?.offsetMinutes ?? 60,
        },
      ],
    ] as const)
      await tx.notificationPreference.upsert({
        where: { userId_type: { userId: user.id, type } },
        create: { ...data, userId: user.id, type, timezone: user.timezone },
        update: { ...data, timezone: user.timezone },
      });
  });
}
