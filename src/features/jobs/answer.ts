import 'server-only';
import { z } from 'zod';
import { locked, type ScheduleUser } from '@/server/lock';
import { UserError } from '@/lib/action-error';
import { dayKey } from '@/lib/time';
import { ownedRound, replayed, type Tx } from './owned';
import { settleScheduleBlock } from './round-blocks';
import { clearJobReminders } from './reminders';
import { STAGE_UNDO_NOTES } from './funnel';
import { followUpNote, moveStage, restoreStageIn } from './applications';
import {
  answerInput,
  answerNote,
  answerPlan,
  calendarDate,
  closedState,
  followUpVersion,
  isOpen,
  owners,
  stages,
} from './domain';

/** A next action as three fields, as Undo carries it. */
const nextShape = z.object({
  nextAction: z.string().max(2000).nullable(),
  nextActionDate: z.iso.date().nullable(),
  actionOwner: z.enum(owners),
});
type Next = z.infer<typeof nextShape>;

/** What How did it go? changed, carried by its Undo (WI-161). */
export const answerUndoInput = z.object({
  roundId: z.string().min(1),
  /** The round's block and the state it was in before the result settled it. */
  block: z
    .object({
      id: z.string().min(1),
      status: z.enum(['PLANNED', 'IN_PROGRESS']),
    })
    .nullable(),
  /** The stage before, and the one the answer moved it to (null: unchanged). */
  stage: z.enum(stages),
  movedTo: z.enum(stages).nullable(),
  closed: closedState.optional(),
  /** The next action before, and the one the answer set (null: none set). */
  before: nextShape,
  set: nextShape.nullable(),
});
export type AnswerUndo = z.infer<typeof answerUndoInput>;

const nextOf = (app: {
  nextAction: string | null;
  nextActionDate: Date | null;
  actionOwner: string;
}): Next => ({
  nextAction: app.nextAction,
  nextActionDate: app.nextActionDate ? calendarDate(app.nextActionDate) : null,
  actionOwner: app.actionOwner as Next['actionOwner'],
});

/** Writes a next action and its one history entry (WI-161: the step an answer sets). */
async function writeNext(
  tx: Tx,
  user: ScheduleUser,
  applicationId: string,
  next: Next,
  now: Date,
) {
  await tx.jobApplication.update({
    where: { id: applicationId },
    data: {
      nextAction: next.nextAction,
      nextActionDate: next.nextActionDate
        ? new Date(next.nextActionDate)
        : null,
      actionOwner: next.actionOwner,
    },
  });
  await tx.jobActivity.create({
    data: {
      userId: user.id,
      applicationId,
      type: 'FOLLOW_UP_SET',
      occurredAt: now,
      note: followUpNote(
        next.nextAction,
        next.nextActionDate,
        next.actionOwner,
      ),
    },
  });
  await clearJobReminders(tx, user.id, { applications: [applicationId] }, now);
}

/**
 * How did it go? (WI-161, the owner's decision 3): one press records the interview as done with
 * the owner's answer, settles its block, and sets what follows. Through moves an application
 * not yet interviewing into Interviewing and asks for the next round to be booked; Waiting
 * waits on the company for five days; Not through closes the application as rejected (WI-160's
 * close: its future interviews are cancelled and its next step cleared). Returns what Undo
 * needs, or null for a replay.
 */
export async function answerRound(
  user: ScheduleUser,
  raw: unknown,
  now = new Date(),
): Promise<AnswerUndo | null> {
  const input = answerInput.parse(raw);
  return locked(user.id, async (tx) => {
    const round = await ownedRound(tx, user.id, input.id);
    const app = round.application;
    if (await replayed(tx, user.id, input.requestId, app.id)) return null;
    if (round.status === 'COMPLETED')
      throw new UserError('This interview already has its result.');
    if (round.status !== 'SCHEDULED')
      throw new UserError('This interview was cancelled.');
    if (!isOpen(app.stage))
      throw new UserError(
        'This application is closed. Move it back to a stage first.',
      );
    if (round.scheduledStart > now)
      throw new UserError('An interview gets its result once it has started.');
    const block = await tx.timeBlock.findFirst({
      where: { interviewRoundId: round.id, dailyPlan: { userId: user.id } },
      select: { id: true, status: true },
    });
    await tx.interviewRound.update({
      where: { id: round.id },
      data: { status: 'COMPLETED', completedAt: now },
    });
    await tx.jobActivity.create({
      data: {
        userId: user.id,
        applicationId: app.id,
        interviewRoundId: round.id,
        type: 'INTERVIEW_RESULT',
        occurredAt: now,
        note: answerNote(round.title, input.answer),
        requestId: input.requestId,
      },
    });
    // A running session on the block refuses the answer, as it refuses a result (WI-145).
    await settleScheduleBlock(tx, user, round.id, 'COMPLETED', now);
    await clearJobReminders(tx, user.id, { rounds: [round.id] }, now);
    const before = nextOf(app);
    const plan = answerPlan(
      input.answer,
      app.stage,
      round.title,
      dayKey(now, user.timezone),
    );
    const moved =
      plan.stage && plan.stage !== app.stage
        ? await moveStage(
            tx,
            user,
            app,
            plan.stage,
            now,
            `After ${round.title}`,
            null,
            round.id,
          )
        : null;
    if (plan.next) await writeNext(tx, user, app.id, plan.next, now);
    return {
      roundId: round.id,
      block:
        block && (block.status === 'PLANNED' || block.status === 'IN_PROGRESS')
          ? { id: block.id, status: block.status }
          : null,
      stage: app.stage as AnswerUndo['stage'],
      movedTo: moved ? plan.stage : null,
      ...(moved?.closed ? { closed: moved.closed } : {}),
      before,
      set: plan.next,
    };
  });
}

/**
 * How did it go?'s Undo (WI-161): the interview waits for its result again, its block is back as
 * it was, the stage moves back (a close brings back what it cancelled), and the next action is
 * the one before, unless a newer one was set since. Every change is one more history entry.
 */
export async function undoAnswer(
  user: ScheduleUser,
  raw: unknown,
  now = new Date(),
) {
  const p = answerUndoInput.parse(raw);
  return locked(user.id, async (tx) => {
    const round = await ownedRound(tx, user.id, p.roundId);
    if (round.status !== 'COMPLETED')
      throw new UserError('This interview’s result already changed.');
    await tx.interviewRound.update({
      where: { id: round.id },
      data: { status: 'SCHEDULED', completedAt: null },
    });
    await tx.jobActivity.create({
      data: {
        userId: user.id,
        applicationId: round.applicationId,
        interviewRoundId: round.id,
        type: 'INTERVIEW_RESULT',
        occurredAt: now,
        note: `${round.title}: result undone`,
      },
    });
    if (p.block)
      await tx.timeBlock.updateMany({
        where: {
          id: p.block.id,
          interviewRoundId: round.id,
          dailyPlan: { userId: user.id },
          status: 'COMPLETED',
        },
        data: { status: p.block.status, completedAt: null },
      });
    let app = round.application;
    if (p.movedTo && app.stage === p.movedTo) {
      await restoreStageIn(
        tx,
        user,
        app,
        { stage: p.stage, closed: p.closed },
        now,
        STAGE_UNDO_NOTES[1],
      );
      app = await tx.jobApplication.findUniqueOrThrow({
        where: { id: app.id },
      });
    }
    // The step the answer set goes back to the one before, unless the owner set a newer one.
    if (
      p.set &&
      followUpVersion(app) ===
        followUpVersion({
          ...p.set,
          nextActionDate: p.set.nextActionDate
            ? new Date(p.set.nextActionDate)
            : null,
        })
    )
      await writeNext(tx, user, app.id, p.before, now);
  });
}
