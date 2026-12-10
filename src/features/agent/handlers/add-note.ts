import 'server-only';
/** A note on Today in the owner's words (WI-102). Undo removes it. */
import { noteInput } from '@/features/notes/service';
import { WRITE_UNDO } from '../write-domain';
import { action, type WriteHandler } from './write';

export const addNote: WriteHandler = {
  async run({ tx, user }, args) {
    const { body } = noteInput.parse(args);
    const note = await tx.quickNote.create({
      data: { userId: user.id, body },
    });
    return {
      result: { done: true, added: 'note', body },
      action: action('add_note', 'Note added', body, {
        kind: WRITE_UNDO.add_note,
        payload: { id: note.id },
      }),
    };
  },
};
