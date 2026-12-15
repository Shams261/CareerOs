import 'server-only';
/** The move card (WI-103): one study or job block to a free time from today to this Sunday. */
import { db } from '@/server/db';
import { hhmm, localInstant } from '@/lib/time';
import { clockOf } from '@/lib/time-input';
import { generateInTransaction } from '@/features/schedule/service';
import { saveBlockIn } from '@/features/schedule/editing';
import { AGENT_NAME } from '@/features/agent/constants';
import { checkBlocks, planWindow } from '../plan-domain';
import { takenOn } from '../plans';
import { REQUEST_UNDO, requestArgs } from '../request-domain';
import {
  cardBlock,
  changed,
  dayOf,
  refused,
  when,
  type CardHandler,
} from './card';
import { openBlock, reopenBlock } from './block';

export const moveBlock: CardHandler = {
  async prepare(ctx, raw) {
    const { user, now, zone, today, card } = ctx;
    const open = await openBlock(ctx, String(raw.blockId));
    if (open.refusal) return open.refusal;
    const { b, study, from, head } = open;
    // A block with recorded time keeps its slot; only a planned one moves (its time is history).
    if (b.status !== 'PLANNED' || b.sessions.length)
      return refused(
        'That block has recorded time or a decision; it keeps its slot.',
      );
    // A move names its day and times; read them by the move's own shape (WI-139).
    const move = requestArgs.move_block.safeParse(raw);
    if (!move.success)
      return refused('A move needs a day, a start and an end.');
    const m = move.data;
    const window = planWindow(today);
    if (m.day < window.first || m.day > window.last)
      return refused(
        `${AGENT_NAME} moves blocks only to ${window.first} to ${window.last}.`,
      );
    const taken = (await takenOn(db(), user.id, m.day, zone, study)).filter(
      (t) => !(+t.start === +b.plannedStart && +t.end === +b.plannedEnd),
    );
    const [checked] = checkBlocks(
      m.day,
      [
        {
          title: b.title,
          kind: b.category,
          start: m.start,
          end: m.end,
          reason: 'Move',
        },
      ],
      taken,
      now,
      zone,
      [],
    );
    if (checked.conflict)
      return refused(
        `${checked.conflict}. No card was made; suggest another time.`,
      );
    return card(
      [
        head,
        `From ${from}`,
        `To ${when(m.day, today)} · ${clockOf(m.start)}–${clockOf(m.end)}`,
      ],
      {
        version: b.updatedAt.toISOString(),
        fromDay: dayOf(b.dailyPlan.date),
        fromStart: hhmm(b.plannedStart, zone),
        fromEnd: hhmm(b.plannedEnd, zone),
      },
    );
  },
  async apply({ tx, user, now, zone }, c) {
    const a = requestArgs.move_block.parse(c.args);
    const b = await cardBlock(tx, user, a.blockId);
    if (
      !b ||
      b.status === 'CANCELLED' ||
      b.updatedAt.toISOString() !== c.snapshot.version
    )
      throw new Error(changed);
    if (b.status !== 'PLANNED' || b.sessions.length || b.interviewRoundId)
      throw new Error(changed);
    if (localInstant(a.day, a.start, zone) <= now)
      throw new Error('That time has passed. Ask again for another time.');
    await generateInTransaction(tx, user, a.day);
    await saveBlockIn(
      tx,
      user,
      {
        id: b.id,
        title: b.title,
        category: b.category,
        description: b.description ?? '',
        goalId: b.goalId ?? '',
        priority: b.priority,
        day: a.day,
        endDay: a.day,
        startLocal: a.start,
        endLocal: a.end,
      },
      false,
      b.updatedAt.toISOString(),
    );
    const moved = await tx.timeBlock.findUniqueOrThrow({
      where: { id: b.id },
      select: { updatedAt: true },
    });
    return {
      kind: REQUEST_UNDO.move_block,
      payload: {
        id: b.id,
        day: c.snapshot.fromDay,
        start: c.snapshot.fromStart,
        end: c.snapshot.fromEnd,
        version: moved.updatedAt.toISOString(),
      },
    };
  },
  reopen: reopenBlock,
};
