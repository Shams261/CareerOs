import 'server-only';
/** One block in free time from today to this Sunday (WI-102). Undo cancels it. */
import { weekdayDate } from '@/lib/time';
import { generateInTransaction } from '@/features/schedule/service';
import { saveBlockIn } from '@/features/schedule/editing';
import { AGENT_NAME } from '@/features/agent/constants';
import { checkBlocks, kindFor, planWindow } from '../plan-domain';
import { knownKinds, takenOn } from '../plans';
import { studyKinds } from '../tools';
import {
  BLOCK_MAX_MINUTES,
  WRITE_UNDO,
  spanMinutes,
  type BlockArgs,
} from '../write-domain';
import { action, refused, type WriteHandler } from './write';

export const addBlock: WriteHandler<{ study: string[]; known: string[] }> = {
  // Read before the lock: the study kinds decide which neighbours a clash may name.
  async before(user) {
    const study = await studyKinds(user.id);
    return { study, known: await knownKinds(user.id, study) };
  },
  async run({ tx, user, now, today, before: { study, known } }, args) {
    const b = args as BlockArgs;
    const window = planWindow(today);
    if (b.day < window.first || b.day > window.last)
      return refused(
        `${AGENT_NAME} adds blocks only from ${window.first} to ${window.last}.`,
      );
    const length = spanMinutes(b.start, b.end);
    if (length > BLOCK_MAX_MINUTES)
      return refused(
        `A block ${AGENT_NAME} adds is ${BLOCK_MAX_MINUTES / 60} hours at most. Offer a plan with propose_blocks instead.`,
      );
    // Routine blocks of that day count as taken, as on Today.
    await generateInTransaction(tx, user, b.day);
    const taken = await takenOn(tx, user.id, b.day, user.timezone, study);
    const [checked] = checkBlocks(
      b.day,
      [{ ...b, reason: 'Asked for' }],
      taken,
      now,
      user.timezone,
      known,
    );
    if (checked.conflict)
      return refused(
        `${checked.conflict}. Nothing was added; offer other times with propose_blocks.`,
      );
    const kind = kindFor(b.kind, known);
    const saved = await saveBlockIn(
      tx,
      user,
      {
        title: b.title,
        category: kind,
        description: '',
        priority: 2,
        day: b.day,
        endDay: b.day,
        startLocal: b.start,
        endLocal: b.end,
      },
      false,
    );
    // The goal as it was added: Undo removes it only while it is still so.
    const { updatedAt } = await tx.timeBlock.findUniqueOrThrow({
      where: { id: saved.id },
      select: { updatedAt: true },
    });
    return {
      result: {
        done: true,
        added: 'block',
        day: b.day,
        time: `${b.start}–${b.end}`,
        title: b.title,
      },
      action: action(
        'add_block',
        'Goal added',
        `${b.day === today ? 'Today' : weekdayDate(b.day)} · ${b.start}–${b.end} · ${b.title} · ${kind}`,
        {
          kind: WRITE_UNDO.add_block,
          payload: { id: saved.id, version: updatedAt.toISOString() },
        },
      ),
    };
  },
};
