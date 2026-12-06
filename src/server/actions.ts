'use server';
import { z } from 'zod';
import { db, owner } from './db';
import { runAction } from './action';
import type { ActionState } from '@/lib/action-state';
/** Marks notifications read, for `ActionForm`: several ids at once (a merged row), one confirmation. */
export async function readNotificationAction(
  _state: ActionState,
  form: FormData,
): Promise<ActionState> {
  // WI-145: through the shared runner, so a failure reads as a message, never an error page.
  return runAction(
    async () => {
      const ids = z.array(z.string().min(1)).min(1).parse(form.getAll('id'));
      const user = await owner();
      await db().notificationLog.updateMany({
        where: { id: { in: ids }, userId: user.id, readAt: null },
        data: { readAt: new Date() },
      });
      return 'Marked read.';
    },
    { area: 'notifications' },
  );
}

/** "Mark all read" in the bell: every notification that was already due, for this owner. */
export async function readAllNotificationsAction(
  _state: ActionState,
  _form: FormData,
): Promise<ActionState> {
  void _form;
  return runAction(
    async () => {
      const user = await owner();
      const done = await db().notificationLog.updateMany({
        where: {
          userId: user.id,
          readAt: null,
          scheduledFor: { lte: new Date() },
        },
        data: { readAt: new Date() },
      });
      return done.count ? 'All marked read.' : 'Nothing was unread.';
    },
    { area: 'notifications' },
  );
}
