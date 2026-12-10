import 'server-only';
/** What the move and delete cards share (WI-103): the block a card may name, and its lines. */
import { db } from '@/server/db';
import { isTestNamed } from '@/lib/test-data';
import { categoryGroup } from '@/lib/categories';
import type { ScheduleUser } from '@/server/lock';
import { AGENT_NAME } from '@/features/agent/constants';
import { goalVisible } from '../domain';
import { studyKinds } from '../tools';
import type { ActionCard } from '../request-domain';
import {
  cardBlock,
  dayOf,
  refused,
  span,
  when,
  type PrepareCtx,
  type Prepared,
  type Tx,
} from './card';

/**
 * The owner's block a move or delete card may name, read for the card: refused unless it is on
 * the plan, visible to Rumi, not an interview's and has no running session.
 */
export async function openBlock(
  { user, zone, today }: PrepareCtx,
  blockId: string,
): Promise<
  | { refusal: Prepared }
  | {
      refusal: null;
      b: NonNullable<Awaited<ReturnType<typeof cardBlock>>>;
      study: string[];
      from: string;
      head: string;
    }
> {
  const [b, study] = await Promise.all([
    cardBlock(db(), user, blockId),
    studyKinds(user.id),
  ]);
  if (!b || b.status === 'CANCELLED')
    return { refusal: refused('That block is not on the plan.') };
  if (!goalVisible(b, study) || isTestNamed(b.title))
    return {
      refusal: refused(
        `${AGENT_NAME} changes only study and job blocks and your own goals.`,
      ),
    };
  if (b.interviewRoundId)
    return {
      refusal: refused(
        'An interview block follows its round: change the round in Jobs.',
      ),
    };
  if (b.sessions.some((s) => !s.endedAt))
    return { refusal: refused('A session is running on that block.') };
  return {
    refusal: null,
    b,
    study,
    from: `${when(dayOf(b.dailyPlan.date), today)} · ${span(b.plannedStart, b.plannedEnd, zone)}`,
    head: `${b.title} · ${categoryGroup(b.category)}`,
  };
}

/** A reopened move or delete card applies against the block as it is after the Undo. */
export async function reopenBlock(tx: Tx, user: ScheduleUser, c: ActionCard) {
  const b = await tx.timeBlock.findFirst({
    where: {
      id: String((c.args as { blockId: string }).blockId),
      dailyPlan: { userId: user.id },
    },
    select: { updatedAt: true },
  });
  if (b) c.snapshot.version = b.updatedAt.toISOString();
}
