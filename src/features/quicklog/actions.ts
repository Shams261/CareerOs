'use server';
import { redirect } from 'next/navigation';
import { runAction } from '@/server/action';
import { db, owner } from '@/server/db';
import type { ActionState } from '@/lib/action-state';
import { dayKey, shortDate } from '@/lib/time';
import { syncSoon } from '@/features/calendar/background';
import { confidenceWord, ladderLine, ladderState } from '@/features/dsa/domain';
import { logWork, quickAttempt, startTarget } from './service';

const perform = (work: () => Promise<string>) =>
  runAction(work, {
    area: 'quicklog',
    // The block is saved; Google Calendar catches up after the response (ADR-010).
    after: async () => syncSoon(await owner()),
  });

/** Start now from a problem or a lesson, and open Focus already running. */
export async function startTargetAction(_state: ActionState, form: FormData) {
  let to = '';
  // The redirect stays outside `perform`, which would catch it; a refusal (another session
  // is running) shows beside the button instead.
  const started = await perform(async () => {
    const run = await startTarget(await owner(), Object.fromEntries(form));
    to = `/focus?block=${encodeURIComponent(run.blockId)}&minutes=${run.minutes}`;
    return 'Started.';
  });
  if (!started.ok) return started;
  redirect(to);
}

/** "How did it go?" in one tap: the attempt, its minutes and the next revision. */
export async function quickAttemptAction(_state: ActionState, form: FormData) {
  return perform(async () => {
    const user = await owner();
    const attempt = await quickAttempt(user, Object.fromEntries(form));
    const problem = await db().dsaProblem.findFirst({
      where: { id: attempt.problemId, userId: user.id },
    });
    if (!problem) return 'Saved.';
    const line = ladderLine(
      ladderState(problem, dayKey(new Date(), user.timezone)),
      shortDate,
    );
    const time = attempt.durationMinutes
      ? ` · ${attempt.durationMinutes} min`
      : '';
    return `Saved as ${confidenceWord(problem.confidence)}${time}.${line ? ` Revision ${line.replace(/^Revision /, '')}.` : ''}`;
  });
}

/** "Log what I did": work already done, as a completed block with its time. */
export async function logWorkAction(_state: ActionState, form: FormData) {
  return perform(async () => {
    await logWork(await owner(), Object.fromEntries(form));
    return `Logged ${Number(form.get('minutes'))} min · ${String(form.get('title') ?? '').trim()}.`;
  });
}
