'use server';
import { weekdayDate } from '@/lib/time';
import { clockOf } from '@/lib/time-input';
import { shiftDay } from '@/lib/day';
import { deleteBlock } from '@/features/deletes/service';
import { blockUndo } from '@/features/deletes/domain';
import { planLine } from './plan-lines';
import { runAction } from '@/server/action';
import type { ActionState } from '@/lib/action-state';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { db, owner } from '@/server/db';
import { minutes } from '@/lib/time';
import { formatDuration, recordedText } from './row';
import { syncSoon } from '@/features/calendar/background';
import {
  saveBlock,
  saveRoutine,
  deleteRoutine,
  PreviewRequired,
  overlapNote,
} from './editing';
import { dateInput } from './domain';
import { recordReview } from './service';
import { locked } from '@/server/lock';
import { adjustLength, completedMessage } from '@/features/execution/service';
import {
  execute,
  logSession,
  stopUnlinkedSession,
} from '@/features/execution/service';
export type { ActionState } from '@/lib/action-state';
type Done =
  | string
  | {
      message: string;
      undo?: ActionState['undo'];
      link?: ActionState['link'];
    };
const perform = (work: () => Promise<Done>) =>
  runAction(work, {
    area: 'schedule',
    known: (error) =>
      error instanceof PreviewRequired
        ? { message: error.message, token: error.token, preview: error.lines }
        : undefined,
    // Local change is committed; Google Calendar catches up after the response (ADR-010).
    after: async () => syncSoon(await owner()),
  });
export async function blockAction(_state: ActionState, form: FormData) {
  return perform(async () => {
    const data = Object.fromEntries(form) as Record<string, string>;
    // Reschedule shows the day beside the start and the length (WI-152). When the day moves
    // and "Ends on" was left alone, the end moves with it, so the goal keeps its length.
    if (
      data.wasDay &&
      data.wasEndDay &&
      data.day &&
      data.day !== data.wasDay &&
      data.endDay === data.wasEndDay
    )
      data.endDay = shiftDay(
        data.wasEndDay,
        Math.round((+new Date(data.day) - +new Date(data.wasDay)) / 86_400_000),
      );
    const moved = !!data.wasDay && data.day !== data.wasDay;
    const saved = await saveBlock(
      await owner(),
      data,
      form.get('allowOverlap') === 'on',
      String(form.get('version') ?? ''),
    );
    // Undo on a new block cancels it (history stays; nothing is deleted).
    // A new block is answered with one quiet line and its time (WI-071).
    return saved.created
      ? {
          message: planLine(String(form.get('startLocal') ?? ''), saved.id),
          undo: { kind: 'cancel-block', payload: { id: saved.id } },
        }
      : moved
        ? `Moved to ${weekdayDate(data.day)} at ${clockOf(data.startLocal)}.`
        : 'Saved for this day.';
  });
}
/** Delete a routine, with the goals it had planned from now on that nobody touched. */
export async function deleteRoutineAction(_state: ActionState, form: FormData) {
  return perform(async () => {
    const gone = await deleteRoutine(
      await owner(),
      z.string().min(1).parse(form.get('id')),
    );
    return gone.cancelled
      ? `Deleted: ${gone.title}, with ${gone.cancelled} planned ${gone.cancelled === 1 ? 'goal' : 'goals'}.`
      : `Deleted: ${gone.title}.`;
  });
}
export async function routineAction(_state: ActionState, form: FormData) {
  return perform(async () => {
    const raw = {
      ...Object.fromEntries(form),
      weekdays: form.getAll('weekdays'),
      enabled: form.get('enabled') === 'on',
    };
    const { changed, added } = await saveRoutine(await owner(), raw, {
      sync: form.get('scope') === 'future',
      token: String(form.get('token') ?? ''),
      version: String(form.get('version') ?? ''),
      allowOverlap: form.get('allowOverlap') === 'on',
    });
    const days = (n: number) => `${n} planned day${n === 1 ? '' : 's'}`;
    if (!form.get('id'))
      return added ? `Routine added to ${days(added)}.` : 'Routine added.';
    return changed
      ? `Routine saved. ${days(changed)} updated.`
      : 'Routine saved. Days already planned keep their times.';
  });
}
export async function executionAction(_state: ActionState, form: FormData) {
  // Start in one click (WI-066): the session begins and Focus opens already running. The
  // redirect stays outside `perform`, which would catch it; a refusal (another session runs)
  // shows beside the button instead.
  if (form.get('action') === 'focus') {
    const id = z.string().min(1).parse(form.get('id'));
    const started = await perform(async () => {
      await execute(await owner(), id, 'start', '', new Date());
      return 'Started.';
    });
    if (!started.ok) return started;
    redirect(`/focus?block=${encodeURIComponent(id)}`);
  }
  return perform(async () => {
    const action = z
      .enum(['start', 'stop', 'complete', 'skip', 'cancel', 'reset', 'delete'])
      .parse(form.get('action'));
    // Delete from the row's menu (WI-066), with the same Undo as the panel's Delete.
    if (action === 'delete') {
      const id = z.string().min(1).parse(form.get('id'));
      const gone = await deleteBlock(await owner(), id);
      return { message: `Removed ${gone.title}.`, undo: blockUndo(id, gone) };
    }
    await execute(
      await owner(),
      z.string().min(1).parse(form.get('id')),
      action,
      String(form.get('reason') ?? ''),
      new Date(),
      {
        intention: String(form.get('intention') ?? ''),
        learned: String(form.get('learned') ?? ''),
        sound: String(form.get('sound') ?? ''),
      },
    );
    const id = String(form.get('id'));
    if (action === 'skip' || action === 'cancel')
      return {
        message: action === 'skip' ? 'Skipped.' : 'Goal cancelled.',
        undo: { kind: 'block-reset', payload: { id } },
      };
    if (action === 'stop') return pausedMessage(id);
    if (action === 'start') return 'Session running.';
    return action === 'complete'
      ? completedMessage(await owner(), id, new Date())
      : 'Saved.';
  });
}
/** A goal's length, shorter or longer, while it is open (WI-182); Done opens at its new end. */
export async function adjustTimeAction(_state: ActionState, form: FormData) {
  return perform(async () => {
    const user = await owner();
    const done = await adjustLength(user, Object.fromEntries(form));
    return `${done.title} is ${formatDuration(done.minutes)} now.${await overlapNote(user.id, done.id, user.timezone)}`;
  });
}
/** Pause says where the block stands (WI-067): "Paused · 12 min so far. Resume when you are ready." */
async function pausedMessage(id: string) {
  const user = await owner();
  const sessions = await db().actualSession.findMany({
    where: { userId: user.id, taskId: id, endedAt: { not: null } },
    select: { startedAt: true, endedAt: true },
  });
  const total = sessions.reduce(
    (n, s) => n + minutes(s.startedAt, s.endedAt!),
    0,
  );
  return `Paused · ${recordedText(total)} so far. Resume when you are ready.`;
}
export async function manualAction(_state: ActionState, form: FormData) {
  return perform(async () => {
    await logSession(await owner(), Object.fromEntries(form));
    return form.get('done') ? 'Time saved. Marked done.' : 'Time saved.';
  });
}
export async function reviewAction(_state: ActionState, form: FormData) {
  return perform(async () => {
    const input = z
      .object({
        day: dateInput,
        notes: z.string().max(1000),
        blocker: z.string().max(500),
        carryForward: z.string().max(500),
        rating: z.union([z.literal(''), z.coerce.number().int().min(1).max(5)]),
      })
      .parse(Object.fromEntries(form));
    const user = await owner();
    await locked(user.id, (tx) =>
      recordReview(tx, user.id, input.day, {
        notes: input.notes,
        blocker: input.blocker,
        carryForward: input.carryForward,
        rating: input.rating === '' ? null : input.rating,
      }),
    );
    return 'Daily review saved.';
  });
}

export async function stopUnlinkedAction(_state: ActionState, form: FormData) {
  return perform(async () => {
    await stopUnlinkedSession(
      await owner(),
      z.string().min(1).parse(form.get('id')),
    );
    return 'Session stopped.';
  });
}
