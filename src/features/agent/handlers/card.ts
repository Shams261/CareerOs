import 'server-only';
/**
 * What every card handler shares (WI-162): its shape and the helpers the cards of WI-103 and
 * WI-118 used inside `requests.ts`. A handler prepares its card (reads, refuses or builds the
 * lines and the snapshot; nothing changes), applies it on the owner's press inside the owner
 * lock against that snapshot, and may refresh the snapshot when an Undo reopens the card.
 */
import type { Prisma } from '@/generated/prisma/client';
import { clockTime, weekdayDate } from '@/lib/time';
import type { ScheduleUser } from '@/server/lock';
import { AGENT_NAME } from '@/features/agent/constants';
import type { ActionCard } from '../request-domain';

export type Tx = Prisma.TransactionClient;
export type Prepared = { result: unknown; card?: ActionCard };
/** What a handler gets when it prepares a card. */
export type PrepareCtx = {
  user: ScheduleUser;
  now: Date;
  zone: string;
  today: string;
  /** The cards this answer already made (WI-162: one attempt card per problem). */
  shown: readonly ActionCard[];
  /** The shown card, with these lines and this snapshot (and the arguments as given). */
  card: (
    summary: string[],
    snapshot: Record<string, string | null>,
    args?: Record<string, unknown>,
  ) => Prepared;
};
/** What a handler gets when the owner presses its card. */
type ApplyCtx = {
  tx: Tx;
  user: ScheduleUser;
  now: Date;
  zone: string;
  today: string;
  /** What the owner filled or pressed on the card: a review's fields, an attempt's result. */
  input: unknown;
};
export type CardHandler = {
  prepare: (ctx: PrepareCtx, raw: Record<string, unknown>) => Promise<Prepared>;
  /** Applies the card; returns its undo, or null when it leaves none. */
  apply: (ctx: ApplyCtx, c: ActionCard) => Promise<ActionCard['undo'] | null>;
  /** After an Undo the card is open again: refresh what it was checked against. */
  reopen?: (tx: Tx, user: ScheduleUser, c: ActionCard) => Promise<void>;
};

export const refused = (error: string): Prepared => ({
  result: { shown: false, error },
});
export const span = (s: Date, e: Date, zone: string) =>
  `${clockTime(s, zone)}–${clockTime(e, zone)}`;
export const dayOf = (d: Date) => d.toISOString().slice(0, 10);
export const when = (day: string, today: string) =>
  day === today ? 'Today' : weekdayDate(day);
export const changed = `Your records changed since ${AGENT_NAME} made this card. Nothing was changed; ask again.`;

/** The owner's block a card may name: visible (study or job search), not an interview's. */
export async function cardBlock(
  client: Pick<Tx, 'timeBlock'>,
  user: ScheduleUser,
  id: string,
) {
  return client.timeBlock.findFirst({
    where: { id, dailyPlan: { userId: user.id } },
    include: {
      sessions: { select: { endedAt: true } },
      dailyPlan: { select: { date: true } },
    },
  });
}
