import 'server-only';
/**
 * "Log what I did" by words (WI-162, Part 7): `logWorkIn`, the kind only when the owner said
 * one ("Other" otherwise, never a guess). Undo removes the logged time while nothing else was
 * recorded on it.
 */
import { logWorkIn } from '@/features/quicklog/service';
import { WRITE_UNDO, logWorkArgs } from '../write-domain';
import { action, type WriteHandler } from './write';

export const logWork: WriteHandler = {
  async run({ tx, user, now }, args) {
    const a = logWorkArgs.parse(args);
    const logged = await logWorkIn(
      tx,
      user,
      {
        title: a.title,
        category: a.kind,
        minutes: a.minutes,
        endLocal: a.endedAt,
      },
      now,
    );
    return {
      result: { done: true, logged: a.title, minutes: a.minutes },
      action: action('log_work', 'Logged', `${a.minutes} min · ${a.title}`, {
        kind: WRITE_UNDO.log_work,
        payload: logged,
      }),
    };
  },
};
