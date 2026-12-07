import { unstable_rethrow } from 'next/navigation';
import type { ActionState } from '@/lib/action-state';

/** What a press says when its request never reached the server, or never came back (WI-154). */
export const NOT_SAVED_OFFLINE = 'Not saved: no connection. Try again.';

/**
 * Runs a form's server action from the browser. Every action answers its own refusals and
 * failures (`runAction`), so a rejected call means the request failed on its way: a weak
 * signal, a dropped connection. That is said beside the button instead of taking the page
 * down, and the form keeps its fields and its request id, so pressing again is deduplicated.
 * Next's own redirect and not-found signals are passed on unchanged.
 */
export async function callAction(
  action: (state: ActionState, form: FormData) => Promise<ActionState>,
  previous: ActionState,
  form: FormData,
): Promise<ActionState> {
  try {
    return await action(previous, form);
  } catch (error) {
    unstable_rethrow(error);
    return { ok: false, message: NOT_SAVED_OFFLINE };
  }
}
