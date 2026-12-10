import { PrismaClient } from '../src/generated/prisma/client';
import { createPgAdapter } from '../src/lib/database';
import { E2E_DATABASE_URL } from '../e2e/env';
import { AGENT_RATE } from '../src/features/agent/domain';

/**
 * The e2e journey's full hour (WI-162, audit H): `fill` gives the one owner a conversation of
 * AGENT_RATE.hour answered questions from 30 minutes ago, so the next question is refused with
 * the time it is free; `clear` deletes that conversation again. Like e2e-close-week.ts it
 * refuses any database whose name does not end in `_e2e`.
 */
const name = decodeURIComponent(new URL(E2E_DATABASE_URL).pathname.slice(1));
if (!/^[a-z0-9_]+_e2e$/.test(name))
  throw new Error(
    `Refusing: the e2e database name must end in _e2e (got ${name}).`,
  );
const TITLE = 'E2E full hour';

async function main() {
  const prisma = new PrismaClient({
    adapter: createPgAdapter(E2E_DATABASE_URL, { max: 2 }),
  });
  try {
    const owner = await prisma.user.findFirstOrThrow({ select: { id: true } });
    if (process.argv[2] === 'clear') {
      await prisma.agentConversation.deleteMany({
        where: { userId: owner.id, title: TITLE },
      });
      return;
    }
    const at = new Date(Date.now() - 30 * 60_000);
    await prisma.agentConversation.create({
      data: {
        userId: owner.id,
        title: TITLE,
        // Older than today's conversations, so the drawer never opens on it.
        updatedAt: new Date(Date.now() - 40 * 24 * 3600_000),
        messages: {
          create: Array.from({ length: AGENT_RATE.hour }, (_, i) => [
            {
              userId: owner.id,
              role: 'USER' as const,
              content: `earlier ${i}`,
              createdAt: at,
            },
            {
              userId: owner.id,
              role: 'ASSISTANT' as const,
              content: `answer ${i}`,
              createdAt: new Date(+at + 1000),
            },
          ]).flat(),
        },
      },
    });
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
