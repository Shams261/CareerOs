import 'server-only';
/**
 * Rumi's small writes (WI-102, ADR-030 class A). Each runs at once inside the answer, under
 * the owner lock, through the same writers the pages use, and comes back as an action with a
 * persistent Undo. The day's count is read under the same lock. Nothing here trusts the
 * model beyond its validated arguments. Covered by tests/agent-writes-database.test.ts.
 */
import { ownerWords } from '@/lib/action-error';
import { db } from '@/server/db';
import type { Prisma } from '@/generated/prisma/client';
import { dayBounds, dayKey } from '@/lib/time';
import { locked, type ScheduleUser } from '@/server/lock';
import { readActions, writeRefusal } from './write-domain';
import type { WriteTool } from '@/features/agent/text';
import { WRITES } from './handlers';
import { refused, type Outcome } from './handlers/write';

type Tx = Prisma.TransactionClient;

/** The changes Rumi made today across the owner's answers, read under the lock. */
async function writesToday(tx: Tx, user: ScheduleUser, now: Date) {
  const start = dayBounds(dayKey(now, user.timezone), user.timezone).start;
  const rows = await tx.agentMessage.findMany({
    where: { userId: user.id, role: 'ASSISTANT', createdAt: { gte: start } },
    select: { metadata: true },
  });
  return rows.reduce((n, r) => n + readActions(r.metadata).length, 0);
}

/**
 * Runs one write for the owner. `inAnswer` is how many this answer already made; `round` and
 * `maxRounds` keep the last rounds free of changes. A refusal changes nothing.
 */
export async function runWrite(
  user: ScheduleUser,
  tool: WriteTool,
  args: Record<string, unknown>,
  now: Date,
  {
    round,
    maxRounds,
    inAnswer,
  }: { round: number; maxRounds: number; inAnswer: number },
): Promise<Outcome> {
  const today = dayKey(now, user.timezone);
  const handler = WRITES[tool];
  // Read before the lock what the write needs (WI-162: the handler's own `before`).
  const before = await handler.before?.(user);
  try {
    return await locked(user.id, async (tx) => {
      const refusal = writeRefusal({
        round,
        maxRounds,
        inAnswer,
        today: await writesToday(tx, user, now),
      });
      if (refusal) return refused(refusal);
      return handler.run({ tx, user, now, today, before }, args);
    });
  } catch (error) {
    // A writer's own refusal (an overlap found by saveBlock, a bad note) is the model's answer.
    const words = ownerWords(error);
    if (words) return refused(words.slice(0, 200));
    throw error;
  }
}

/**
 * Undo on one of Rumi's changes (WI-102): the action is read from the owner's own answer, its
 * stored undo runs only when it is the one its tool leaves, and the action reads "undone".
 */
export async function undoWrite(
  user: ScheduleUser,
  messageId: string,
  actionId: string,
  run: (kind: string, payload: unknown) => Promise<string>,
) {
  const message = await db().agentMessage.findFirst({
    where: { id: messageId, userId: user.id, role: 'ASSISTANT' },
    select: { id: true, metadata: true },
  });
  if (!message) throw new Error('This answer no longer exists.');
  const base =
    message.metadata && typeof message.metadata === 'object'
      ? (message.metadata as Record<string, unknown>)
      : {};
  const actions = readActions(base);
  const a = actions.find((x) => x.id === actionId);
  if (!a) throw new Error('This change is not on the answer.');
  if (a.status === 'undone') throw new Error('This change is already undone.');
  const words = await run(a.undo.kind, a.undo.payload);
  a.status = 'undone';
  await db().agentMessage.update({
    where: { id: message.id },
    data: { metadata: { ...base, actions } as Prisma.InputJsonValue },
  });
  return words;
}
