import 'server-only';
/**
 * The one writer of an answer's metadata (WI-162, ARCH-7). Called inside the owner lock, it
 * reads the stored object afresh and replaces only the keys it is given, so an Undo never
 * writes back a copy read before another change (such as the lines Rumi kept) and loses it.
 */
import type { Prisma } from '@/generated/prisma/client';
import type { ScheduleUser } from '@/server/lock';

export async function patchAnswer(
  tx: Prisma.TransactionClient,
  user: ScheduleUser,
  messageId: string,
  patch: Record<string, unknown>,
) {
  const message = await tx.agentMessage.findFirst({
    where: { id: messageId, userId: user.id },
    select: { metadata: true },
  });
  if (!message) throw new Error('This answer no longer exists.');
  const base =
    message.metadata && typeof message.metadata === 'object'
      ? (message.metadata as Record<string, unknown>)
      : {};
  await tx.agentMessage.update({
    where: { id: messageId },
    data: { metadata: { ...base, ...patch } as Prisma.InputJsonValue },
  });
}
