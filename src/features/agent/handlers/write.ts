import 'server-only';
/**
 * What every write handler shares (WI-162): a change Rumi makes at once inside the answer
 * (ADR-030 class A), under the owner lock, through the pages' own writers, that comes back as
 * an action with a persistent Undo. `before` reads what the write needs outside the lock.
 */
import { randomUUID } from 'node:crypto';
import type { ScheduleUser } from '@/server/lock';
import type { WriteTool } from '@/features/agent/text';
import { weekdayDate } from '@/lib/time';
import type { WriteAction } from '../write-domain';
import type { ActionCard } from '../request-domain';
import type { Tx } from './card';

/**
 * What a write gives back: the model's result, the change with its Undo, or (WI-162: a likely
 * duplicate application) a card for the owner to press instead.
 */
export type Outcome = {
  result: unknown;
  action?: WriteAction;
  card?: ActionCard;
};
type WriteCtx<B> = {
  tx: Tx;
  user: ScheduleUser;
  now: Date;
  today: string;
  before: B;
};
// Method signatures, so the map of every handler can hold each one's own `before`.
export type WriteHandler<B = undefined> = {
  before?(user: ScheduleUser): Promise<B>;
  run(ctx: WriteCtx<B>, args: Record<string, unknown>): Promise<Outcome>;
};

export const action = (
  tool: WriteTool,
  label: string,
  detail: string,
  undo: WriteAction['undo'],
): WriteAction => ({
  id: randomUUID(),
  tool,
  label,
  detail,
  undo,
  status: 'done',
});
export const refused = (error: string): Outcome => ({
  result: { done: false, error },
});
/** "Today" or "Wed 9 Dec": a day as a receipt says it. */
export const dayWords = (day: string, today: string) =>
  day === today ? 'Today' : weekdayDate(day);
