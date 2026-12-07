import { PrismaClient } from '../src/generated/prisma/client';
import { createPgAdapter } from '../src/lib/database';
import { E2E_DATABASE_URL } from '../e2e/env';
import { closeWeekWindow } from '../src/features/week/close';
import { repeatedInstant } from '../src/lib/time';

/**
 * The e2e journey's week to close (WI-157): three goals in the week Progress can close now for
 * the one owner (last week, or this week from Sunday 17:00), one of them done, so the journey
 * can carry one, drop one and close the week, and one 40-minute session on its Monday, so the
 * week has a day counted and the season a session of whole minutes (the journeys' own last
 * seconds). Prints the week. Like e2e-curriculum.ts it refuses any database whose name does
 * not end in `_e2e`.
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
    const owner = await prisma.user.findFirstOrThrow({
      select: { id: true, timezone: true },
    });
    const w = closeWeekWindow(new Date(), owner.timezone);
    const titles = [
      ['Close-week goal: read the queue chapter', true],
      ['Close-week goal: three mock interviews', false],
      ['Close-week goal: tidy the notes', false],
    ] as const;
    const taken = await prisma.weekGoal.count({
      where: { userId: owner.id, weekStart: new Date(w.week) },
    });
    for (const [i, [title, done]] of titles.entries())
      await prisma.weekGoal.create({
        data: {
          userId: owner.id,
          weekStart: new Date(w.week),
          title,
          ordering: taken + i,
          completedAt: done ? new Date() : null,
        },
      });
    await prisma.actualSession.create({
      data: {
        userId: owner.id,
        category: 'Reading',
        startedAt: repeatedInstant(w.week, '10:00', owner.timezone),
        endedAt: repeatedInstant(w.week, '10:40', owner.timezone),
      },
    });
    console.log(JSON.stringify({ week: w.week, evening: w.evening }));
  } finally {
    await prisma.$disconnect();
  }
}
main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
