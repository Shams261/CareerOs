'use server';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { runAction } from '@/server/action';
import { owner } from '@/server/db';
import type { ActionState } from '@/lib/action-state';
import { syncSoon } from '@/features/calendar/background';
import { markFresh } from '@/server/undo-seal';
import { SPRINT_LENGTHS } from './domain';
import {
  deleteSprint,
  keepGoing,
  resetWorkspace,
  setSprintDays,
} from './service';

const length = z
  .string()
  .transform((v) => (v === '' || v === 'none' ? null : Number(v)))
  .refine(
    (v) => v === null || (SPRINT_LENGTHS as readonly number[]).includes(v),
    'Choose 7, 14 or 30 days, or no length.',
  );

const resetInput = z.object({
  confirm: z.string().max(20),
  keep: z.enum(['yes', 'no'], {
    message: 'Choose whether to keep this sprint.',
  }),
  name: z.string().trim().max(80, 'Keep the name to 80 characters.').optional(),
  note: z
    .string()
    .trim()
    .max(280, 'Keep the note to 280 characters.')
    .optional(),
  nextDays: length,
  requestId: z.string().uuid(),
});

/** Start fresh (WI-169): keep the stretch as a sprint or not, then clear it. Home opens after. */
export async function startFreshAction(
  _s: ActionState,
  form: FormData,
): Promise<ActionState> {
  const state = await runAction(
    async () => {
      const user = await owner();
      const input = resetInput.parse({
        confirm: String(form.get('confirm') ?? ''),
        keep: String(form.get('keep') ?? ''),
        name: String(form.get('name') ?? '') || undefined,
        note: String(form.get('note') ?? '') || undefined,
        nextDays: String(form.get('nextDays') ?? ''),
        requestId: String(form.get('requestId') ?? ''),
      });
      const done = await resetWorkspace(user, {
        ...input,
        keep: input.keep === 'yes',
      });
      // The queued Google events go in this sync pass, or the next one that can.
      if (done.events) syncSoon(user);
      // Every Undo handed out before this press is refused from now on.
      markFresh(user.id);
      return done.sprintId ? 'Sprint kept. Starting fresh.' : 'Starting fresh.';
    },
    { area: 'sprint' },
  );
  if (state.ok) redirect('/today');
  return state;
}

/** Settings → Sprint length: 7, 14 or 30 days, or none. */
export async function sprintLengthAction(_s: ActionState, form: FormData) {
  return runAction(
    async () => {
      const days = length.parse(String(form.get('days') ?? ''));
      await setSprintDays(await owner(), days);
      return days ? `Sprint length: ${days} days.` : 'No sprint length.';
    },
    { area: 'sprint' },
  );
}

/** Home's end card: Keep going removes the length. */
export async function keepGoingAction(): Promise<ActionState> {
  return runAction(
    async () => {
      await keepGoing(await owner());
      return 'Keep going. No length now.';
    },
    { area: 'sprint' },
  );
}

/** A kept sprint's page: Delete sprint, for good. */
export async function deleteSprintAction(_s: ActionState, form: FormData) {
  const state = await runAction(
    async () => {
      await deleteSprint(await owner(), String(form.get('id') ?? ''));
      return 'Sprint deleted.';
    },
    { area: 'sprint' },
  );
  if (state.ok) redirect('/progress?sprint=deleted#sprints');
  return state;
}
