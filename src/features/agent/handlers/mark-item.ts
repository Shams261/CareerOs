import 'server-only';
/** The roadmap card (WI-118): one roadmap item started or done. */
import { db } from '@/server/db';
import { isTestNamed } from '@/lib/test-data';
import { applyItemOpIn } from '@/features/roadmap/service';
import { itemStatePayload } from '@/features/roadmap/undo';
import { REQUEST_UNDO, requestArgs } from '../request-domain';
import { changed, refused, type CardHandler } from './card';

export const markItem: CardHandler = {
  async prepare({ user, card }, raw) {
    const a = raw as { itemId: string; mark: 'start' | 'done' };
    const item = await db().roadmapItem.findFirst({
      where: {
        id: a.itemId,
        userId: user.id,
        roadmap: { studyAi: true, archivedAt: null },
      },
      select: {
        title: true,
        section: true,
        status: true,
        dsaProblemId: true,
        updatedAt: true,
        roadmap: { select: { title: true } },
      },
    });
    if (!item || isTestNamed(item.title))
      return refused('That item is not on your roadmaps.');
    if (item.dsaProblemId)
      return refused(
        'That item follows Practice: a log_attempt card on its problem marks it.',
      );
    if (
      a.mark === 'done' ? item.status === 'DONE' : item.status !== 'NOT_STARTED'
    )
      return refused(
        item.status === 'DONE'
          ? 'It is already done.'
          : 'It is already started.',
      );
    return card(
      [
        `${item.title} · ${item.roadmap.title}`,
        item.section,
        a.mark === 'done'
          ? 'Mark done: its first revision comes in 7 days. Undo puts it back.'
          : 'Mark started. Undo puts it back.',
      ],
      { version: item.updatedAt.toISOString() },
    );
  },
  async apply({ tx, user, now }, c) {
    const a = requestArgs.mark_item.parse(c.args);
    const item = await tx.roadmapItem.findFirst({
      where: { id: a.itemId, userId: user.id },
    });
    if (!item || item.updatedAt.toISOString() !== c.snapshot.version)
      throw new Error(changed);
    const done = await applyItemOpIn(
      tx,
      user,
      { id: item.id, op: a.mark },
      now,
    );
    return {
      kind: REQUEST_UNDO.mark_item,
      // The item as it was, and the week's goals its Done finished (WI-158, ARCH-12).
      payload: {
        ...itemStatePayload(item),
        weekGoalIds: 'fulfilled' in done ? done.fulfilled : [],
      },
    };
  },
  // WI-118: a reopened card runs again against the item as it is now.
  async reopen(tx, user, c) {
    const item = await tx.roadmapItem.findFirst({
      where: {
        id: String((c.args as { itemId: string }).itemId),
        userId: user.id,
      },
      select: { updatedAt: true },
    });
    if (item) c.snapshot.version = item.updatedAt.toISOString();
  },
};
