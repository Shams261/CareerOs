import 'server-only';
/** The delete card (WI-103): one study or job block, with any recorded time on it. */
import { deleteBlockIn } from '@/features/deletes/service';
import { blockUndo } from '@/features/deletes/domain';
import { requestArgs } from '../request-domain';
import { cardBlock, changed, type CardHandler } from './card';
import { openBlock, reopenBlock } from './block';

export const deleteBlock: CardHandler = {
  async prepare(ctx, raw) {
    const open = await openBlock(ctx, String(raw.blockId));
    if (open.refusal) return open.refusal;
    const { b, from, head } = open;
    return ctx.card(
      [
        head,
        from,
        b.sessions.length
          ? 'Its recorded time goes with it; Undo brings both back.'
          : 'Undo brings it back.',
      ],
      { version: b.updatedAt.toISOString() },
    );
  },
  async apply({ tx, user }, c) {
    const a = requestArgs.delete_block.parse(c.args);
    const b = await cardBlock(tx, user, a.blockId);
    if (
      !b ||
      b.status === 'CANCELLED' ||
      b.updatedAt.toISOString() !== c.snapshot.version
    )
      throw new Error(changed);
    const gone = await deleteBlockIn(tx, user, b.id);
    return blockUndo(b.id, gone);
  },
  reopen: reopenBlock,
};
