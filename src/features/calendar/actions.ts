'use server';
import { runAction } from '@/server/action';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { owner } from '@/server/db';
import type { ActionState } from '@/lib/action-state';
import {
  beginOAuth,
  CalendarError,
  defaultDeps,
  disconnectCalendar,
  errorMessages,
  getConnection,
  resolveConflict,
  saveExcludedCategories,
  syncCalendar,
} from './service';
import { OAUTH_COOKIE, OAUTH_COOKIE_PATH } from './domain';

function deps() {
  const d = defaultDeps();
  if (!d) throw new CalendarError('not_configured');
  return d;
}
const perform = (work: () => Promise<string>) =>
  runAction(work, {
    area: 'calendar',
    fallback: errorMessages.unexpected,
    known: (error) => {
      // A failed calendar call can still change the connection's state on Settings.
      revalidatePath('/settings');
      if (error instanceof CalendarError)
        return { message: errorMessages[error.code] };
      if (error instanceof z.ZodError) return { message: 'Invalid request.' };
      return undefined;
    },
  });

/** Server action (origin-checked by Next) that starts OAuth with a fresh state cookie. */
export async function connectCalendarAction() {
  const d = deps();
  const { url, cookie } = beginOAuth(await owner(), d);
  (await cookies()).set(OAUTH_COOKIE, cookie, {
    httpOnly: true,
    sameSite: 'lax',
    secure: new URL(d.config.redirectUri).protocol === 'https:',
    path: OAUTH_COOKIE_PATH,
    maxAge: 600,
  });
  redirect(url);
}

export async function syncNowAction(): Promise<ActionState> {
  return perform(async () => {
    const r = await syncCalendar(await owner(), deps());
    if (!r.ok) throw new CalendarError(r.code);
    const s = r.summary;
    return `Synced. ${s.creates + s.patches + s.deletes} change(s) sent, ${s.inboundUpdates + s.inboundCancels} received${s.conflicts ? `, ${s.conflicts} conflict(s) need a decision` : ''}.`;
  });
}

export async function resolveConflictAction(_s: ActionState, form: FormData) {
  const choice = form.get('choice') === 'remote' ? 'remote' : 'local';
  const result = await perform(async () => {
    await resolveConflict(
      await owner(),
      z.string().min(1).parse(form.get('id')),
      choice,
      deps(),
    );
    return 'Conflict resolved.';
  });
  // The resolved conflict leaves the list, so confirm at panel level instead of in its form.
  if (result.ok) redirect(`/settings?google=resolved_${choice}#calendar`);
  return result;
}

export async function categoriesAction(_s: ActionState, form: FormData) {
  return perform(async () => {
    const all = form.getAll('category').map(String);
    // WI-167 (T2-15): one box per group on screen; a ticked box carries its group's kinds,
    // one per line, so "Job search" covers interviews too.
    const synced = new Set(
      form.getAll('sync').flatMap((v) => String(v).split('\n')),
    );
    await saveExcludedCategories(
      await owner(),
      all.filter((c) => !synced.has(c)),
    );
    return 'Categories saved.';
  });
}

export async function disconnectAction(_s: ActionState, form: FormData) {
  const user = await owner();
  const conn = await getConnection(user.id);
  const remove = form.get('remove') === 'on';
  const name = conn?.calendarName ?? 'Silsila';
  if (remove && form.get('confirm') !== name)
    return {
      message: `Type the calendar name "${name}" exactly to confirm removing it.`,
    };
  let removed = false;
  const result = await perform(async () => {
    removed = (
      await disconnectCalendar(user, { removeCalendar: remove }, deps())
    ).removed;
    return 'Disconnected.';
  });
  // The connected panel (and this form) is replaced after disconnecting: confirm at panel level.
  if (result.ok)
    redirect(
      `/settings?google=${removed ? 'removed' : 'disconnected'}#calendar`,
    );
  return result;
}
