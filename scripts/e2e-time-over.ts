import { PrismaClient } from '../src/generated/prisma/client';
import { createPgAdapter } from '../src/lib/database';
import { E2E_DATABASE_URL } from '../e2e/env';

/**
 * The e2e journeys' clock (WI-182): Done opens only once a goal's time is over, and a journey
 * cannot wait twenty-five minutes. This ends the planned time of the one owner's goal whose
 * session is running (or, with none running, of every goal still open today) a second ago.
 * Like e2e-close-week.ts it refuses any database whose name does not end in `_e2e`.
 */
const name = decodeURIComponent(new URL(E2E_DATABASE_URL).pathname.slice(1));
if (!/^[a-z0-9_]+_e2e$/.test(name))
  throw new Error(
    `Refusing: the e2e database name must end in _e2e (got ${name}).`,
  );

async function main() {
  const prisma = new PrismaClient({
    adapter: createPgAdapter(E2E_DATABASE_URL, { max: 2 }),
  });
  try {
    const owner = await prisma.user.findFirstOrThrow({ select: { id: true } });
    const now = Date.now();
    const running = await prisma.actualSession.findFirst({
      where: { userId: owner.id, endedAt: null, taskId: { not: null } },
      select: { taskId: true },
    });
    const open = await prisma.timeBlock.findMany({
      where: running
        ? { id: running.taskId! }
        : {
            dailyPlan: { userId: owner.id },
            status: { in: ['PLANNED', 'IN_PROGRESS'] },
            plannedEnd: { gt: new Date(now) },
            plannedStart: { lt: new Date(now + 24 * 3600_000) },
          },
      select: { id: true },
    });
    for (const b of open)
      await prisma.timeBlock.update({
        where: { id: b.id },
        data: {
          // A second long and over: a started goal's whole length is worked, a goal never
          // started has its time behind it.
          plannedStart: new Date(now - 1001),
          plannedEnd: new Date(now - 1000),
        },
      });
    console.log(JSON.stringify({ ended: open.length }));
  } finally {
    await prisma.$disconnect();
  }
}
void main();
