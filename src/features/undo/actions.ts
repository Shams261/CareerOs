'use server';
import { failure } from '@/server/action';
import { revalidatePath } from 'next/cache';
import { forgetAll } from '@/server/memo';
import { owner } from '@/server/db';
import { z } from 'zod';
import { syncSoon } from '@/features/calendar/background';
import { undoWrite } from '@/features/agent/writes';
import { restore } from './service';
import { claimUndo } from '@/server/undo-seal';

/**
 * Called from the Undo button beside a success message. Since WI-167 (SEC-4) it runs only an
 * Undo the server sealed when it handed it out, once; a kind that removes or reopens the owner's
 * own record may still come unsealed (a receipt built in the browser).
 */
export async function undoAction(
  kind: string,
  payload: unknown,
  seal?: string,
) {
  const user = await owner();
  const claim = claimUndo(kind, payload, seal, Date.now(), user.id);
  if (!claim.ok)
    return {
      ok: false,
      message: 'This Undo has expired or was used. Nothing was changed.',
    };
  try {
    const message = await restore(user, kind, payload);
    forgetAll();
    revalidatePath('/', 'layout');
    return { ok: true, message };
  } catch (error) {
    claim.release();
    return {
      ok: false,
      message: failure(error, 'undo', 'Unable to undo. Reload and try again.'),
    };
  }
}

/**
 * Undo on one of Rumi's changes (WI-102): the stored undo of the owner's own answer. It lives
 * with the other undo since WI-139, so Rumi's code never reaches into the undo feature.
 */
export async function undoWriteAction(
  messageId: string,
  actionId: string,
): Promise<{ ok: boolean; message: string }> {
  try {
    const user = await owner();
    const message = await undoWrite(
      user,
      z.string().min(1).max(40).parse(messageId),
      z.string().min(1).max(60).parse(actionId),
      (kind, payload) => restore(user, kind, payload),
    );
    forgetAll();
    for (const path of ['/rumi', '/today', '/calendar']) revalidatePath(path);
    syncSoon(user);
    return { ok: true, message };
  } catch (error) {
    return {
      ok: false,
      message: failure(error, 'agent', 'Unable to undo. Reload and try again.'),
    };
  }
}
