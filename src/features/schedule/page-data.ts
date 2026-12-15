import { ensureRoutineGoals } from '@/features/week/service';
import 'server-only';
import { db } from '@/server/db';
import { memo } from '@/server/memo';
import type { ScheduleUser } from '@/server/lock';
import { ownerWords } from '@/lib/action-error';
import { getConnection } from '@/features/calendar/service';
import { generateThroughSunday } from './service';
import { HREF_SELECT, inPractice, itemHref, shownTitle } from '@/lib/item-href';
import { areasOf, type AreaFlags } from '@/features/areas/domain';
import { kindSuggestions } from './kinds';

/**
 * The kinds the owner has used (WI-153), most recent first: routines, planned goals and the
 * week's goals, in one statement. A snapshot: every write drops it.
 */
export const ownKinds = (user: { id: string }) =>
  memo(user.id, 'kinds', async () => {
    const rows = await db().$queryRaw<{ category: string }[]>`
      SELECT category FROM (
        SELECT category, "updatedAt" AS at FROM "RoutineBlock"
          WHERE "userId" = ${user.id}
        UNION ALL
        SELECT b.category, b."plannedStart" FROM "TimeBlock" b
          JOIN "DailyPlan" p ON p.id = b."dailyPlanId"
          WHERE p."userId" = ${user.id}
        UNION ALL
        SELECT category, "createdAt" FROM "WeeklyPriority"
          WHERE "userId" = ${user.id} AND category IS NOT NULL
      ) k
      GROUP BY category ORDER BY max(at) DESC LIMIT 24`;
    return rows.map((r) => r.category);
  });

/** What Plan reads for a week (WI-129, moved from the page). */
export async function planPage(
  user: ScheduleUser & AreaFlags,
  today: string,
  days: string[],
) {
  // Only the week's plans wait for generation; the rest starts at once (WI-061).
  // Each routine is one goal of its week (WI-180), linked once its days are planned.
  const generated = generateThroughSunday(user, today)
    .then(() => ensureRoutineGoals(user, days[0], new Date()))
    .then(
      () => '',
      (error) => ownerWords(error) ?? 'Unable to plan this week.',
    );
  const [routines, plans, goals, connection, generationError, nudges, own] =
    await Promise.all([
      db().routineBlock.findMany({
        where: { userId: user.id },
        orderBy: { createdAt: 'asc' },
      }),
      generated.then(() =>
        db().dailyPlan.findMany({
          where: {
            userId: user.id,
            date: { gte: new Date(days[0]), lte: new Date(days[6]) },
          },
          include: {
            blocks: {
              orderBy: { plannedStart: 'asc' },
              include: {
                sessions: {
                  select: { id: true, startedAt: true, endedAt: true },
                },
              },
            },
          },
        }),
      ),
      db().goal.findMany({
        where: { userId: user.id },
        select: { id: true, title: true },
      }),
      getConnection(user.id),
      generated,
      // The owner's study kinds, so other blocks read quietly (WI-141).
      db().studyNudgeSetting.findUnique({
        where: { userId: user.id },
        select: { studyCategories: true },
      }),
      ownKinds(user),
    ]);
  // Linked interviews, so a block named "Company — Round" reads as the round here too.
  // Usually no linked block exists and this costs nothing.
  const roundIds = plans.flatMap((p) =>
    p.blocks.flatMap((b) => (b.interviewRoundId ? [b.interviewRoundId] : [])),
  );
  const rounds = roundIds.length
    ? await db().interviewRound.findMany({
        where: { id: { in: roundIds }, userId: user.id },
        select: {
          id: true,
          title: true,
          application: { select: { company: true } },
        },
      })
    : [];
  return {
    routines,
    plans,
    goals,
    connection,
    generationError,
    rounds,
    study: nudges?.studyCategories ?? [],
    kinds: kindSuggestions(own, areasOf(user)),
  };
}

/**
 * What the blocks are for (WI-147): the problem or the lesson a block was scheduled for, by
 * block id, with where it opens. Read under the owner's id, so a link never leads into
 * another workspace; usually no block has a target and this costs nothing.
 */
export async function blockTargets(
  user: ScheduleUser,
  blocks: {
    id: string;
    dsaProblemId: string | null;
    roadmapItemId: string | null;
  }[],
) {
  const problemIds = blocks.flatMap((b) => b.dsaProblemId ?? []);
  const itemIds = blocks.flatMap((b) => b.roadmapItemId ?? []);
  const [problems, items] = await Promise.all([
    problemIds.length
      ? db().dsaProblem.findMany({
          where: { id: { in: problemIds }, userId: user.id },
          select: { id: true, title: true },
        })
      : [],
    itemIds.length
      ? db().roadmapItem.findMany({
          where: { id: { in: itemIds }, userId: user.id },
          select: {
            id: true,
            title: true,
            roadmapId: true,
            section: true,
            dsaProblemId: true,
            ...HREF_SELECT,
          },
        })
      : [],
  ]);
  const out: Record<string, { href: string; label: string; title: string }> =
    {};
  for (const b of blocks) {
    const p = problems.find((x) => x.id === b.dsaProblemId);
    const i = items.find((x) => x.id === b.roadmapItemId);
    if (p)
      out[b.id] = {
        href: `/dsa/${p.id}`,
        label: 'Open the problem',
        title: p.title,
      };
    else if (i)
      out[b.id] = {
        href: itemHref(i),
        // A Practice lesson, or an item of any other roadmap (WI-148).
        label: inPractice(i) ? 'Open the lesson' : 'Open the item',
        // As the screen names the item (WI-159, X).
        title: shownTitle(i.title),
      };
  }
  return out;
}
