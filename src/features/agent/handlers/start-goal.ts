import 'server-only';
/**
 * Start by words (WI-162, Part 7): a goal of the week (`startGoalIn`), a time on today's plan
 * (the row's Start), a problem or a lesson (`startOccurrenceIn`), or "25 minutes of X" as a new
 * goal that starts now (`addDayGoalIn`). Its Cancel takes the start back for one minute (D18).
 */
import { dayKey } from '@/lib/time';
import { executeIn, CANCEL_START_MS } from '@/features/execution/service';
import { addDayGoalIn, startGoalIn } from '@/features/quicklog/goals';
import { resolveTarget, startOccurrenceIn } from '@/features/quicklog/service';
import { WRITE_UNDO, startGoalArgs } from '../write-domain';
import { action, refused, type WriteHandler } from './write';

export const startGoal: WriteHandler = {
  async run({ tx, user, now }, args) {
    const a = startGoalArgs.parse(args);
    const minutes = a.minutes ?? 25;
    // Today's times before the Start, with their status, so Cancel knows whether the Start
    // made its time and, when it did not, what to put back (Planned, or a paused In progress).
    const before = new Map(
      (
        await tx.timeBlock.findMany({
          where: {
            dailyPlan: {
              userId: user.id,
              date: new Date(dayKey(now, user.timezone)),
            },
          },
          select: { id: true, status: true },
        })
      ).map((b) => [b.id, b.status]),
    );
    let blockId: string;
    let madeGoal: string | undefined;
    if (a.goalId)
      blockId = (
        await startGoalIn(tx, user, { goalId: a.goalId, minutes }, now)
      ).blockId;
    else if (a.blockId) {
      blockId = a.blockId;
      await executeIn(tx, user, blockId, 'start', '', now);
    } else if (a.problemId || a.itemId) {
      const t = await resolveTarget(
        tx,
        user.id,
        a.problemId ? `problem:${a.problemId}` : `lesson:${a.itemId}`,
      );
      blockId = (await startOccurrenceIn(tx, user, t, minutes, now)).blockId;
    } else if (a.title) {
      const made = await addDayGoalIn(
        tx,
        user,
        {
          title: a.title,
          start: true,
          durationMinutes: minutes,
          category: a.kind,
        },
        now,
      );
      blockId = made.blockId!;
      madeGoal = made.goalId ?? undefined;
    } else
      return refused(
        'Say what to start: read get_goals and pass the goalId or blockId of what is on or next, or a title for something new.',
      );
    const session = await tx.actualSession.findFirst({
      where: { userId: user.id, endedAt: null, taskId: blockId },
      select: { id: true },
    });
    const block = await tx.timeBlock.findUniqueOrThrow({
      where: { id: blockId },
      select: { title: true },
    });
    if (!session) return refused('Nothing started. Open Focus.');
    const made = !before.has(blockId);
    const was = before.get(blockId);
    const done = action(
      'start_goal',
      'Started',
      `${block.title} · ${minutes} min`,
      {
        kind: WRITE_UNDO.start_goal,
        payload: {
          sessionId: session.id,
          made,
          ...(was === 'IN_PROGRESS' ? { status: was } : {}),
          ...(madeGoal ? { goalId: madeGoal } : {}),
        },
      },
    );
    return {
      result: { done: true, started: block.title, minutes, focus: '/focus' },
      action: {
        ...done,
        until: new Date(+now + CANCEL_START_MS).toISOString(),
      },
    };
  },
};
