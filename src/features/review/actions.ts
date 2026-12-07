'use server';
import { runAction } from '@/server/action';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { owner } from '@/server/db';
import type { ActionState } from '@/lib/action-state';
import { syncSoon } from '@/features/calendar/background';
import { prepareNextWeek, saveReview } from './service';
import { shortWeekLabel } from './labels';

const perform = (work: () => Promise<string>) =>
  runAction(work, { area: 'review' });

/**
 * Close the week (WI-157, ADR-039), from the card on Progress: the two answers are saved, and
 * "Close the week" marks the week's review completed, once. "Save answers" keeps them without
 * closing. The other three answers a review may hold are left as they are.
 */
export async function closeWeekAction(_s: ActionState, f: FormData) {
  const intent = f.get('intent') === 'complete' ? 'complete' : 'draft';
  return perform(async () => {
    const r = await saveReview(await owner(), {
      ...Object.fromEntries(f),
      intent,
    });
    return intent === 'complete'
      ? `Week of ${shortWeekLabel(r.weekStart.toISOString().slice(0, 10))} closed.`
      : 'Answers saved.';
  });
}
/** Generates next week from routines, then lets Calendar sync publish after the response. */
export async function prepareNextWeekAction(_s: ActionState, f: FormData) {
  return perform(async () => {
    const user = await owner();
    const r = await prepareNextWeek(user, z.string().parse(f.get('monday')));
    syncSoon(user);
    revalidatePath('/calendar');
    return r.generated
      ? `Prepared ${r.generated} day${r.generated === 1 ? '' : 's'}: ${r.blocks} goal${r.blocks === 1 ? '' : 's'} scheduled for next week.`
      : `Next week was already prepared (${r.blocks} goals). Nothing changed.`;
  });
}
