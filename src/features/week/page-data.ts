import 'server-only';
import { db } from '@/server/db';
import type { ScheduleUser } from '@/server/lock';
import { dayKey } from '@/lib/time';
import { shiftDay, weekOf } from '@/lib/day';
import { HREF_SELECT, itemHref } from '@/lib/item-href';
import {
  goalKind,
  goalLabel,
  goalProgress,
  inWeek,
  routineWeek,
  type GoalKind,
  type RoutineGoal,
} from './domain';

const date = (d: string) => new Date(d);
const key = (d: Date) => d.toISOString().slice(0, 10);

/**
 * The week's routines, each one of the week's goals (WI-178, the owner's decision of
 * 2026-12-14: a routine is one goal, "DSA practice · 3 of 5 days"). Its days are the planned
 * rows made from it that are no week goal's occurrence and were not cancelled; a day is done
 * when it was marked Done (`COMPLETED`). Callers add these to the week's goals before counting
 * (`weekFact`, `weekNumber`, `weekFactsLine`). One query.
 */
export async function routineGoals(
  userId: string,
  weekStart: string,
  /** The caller's transaction when it reads under the owner lock (the reminder job). */
  client: Pick<ReturnType<typeof db>, 'timeBlock'> = db(),
): Promise<RoutineGoal[]> {
  const rows = await client.timeBlock.findMany({
    where: {
      routineKey: { not: null },
      weekGoalId: null,
      status: { not: 'CANCELLED' },
      dailyPlan: {
        userId,
        date: { gte: date(weekStart), lte: date(shiftDay(weekStart, 6)) },
      },
    },
    select: { routineKey: true, title: true, status: true },
    orderBy: { plannedStart: 'asc' },
  });
  return routineWeek(
    rows.map((r) => ({
      routineKey: r.routineKey!,
      title: r.title,
      done: r.status === 'COMPLETED',
    })),
  );
}

/** One occurrence of a goal: a block on a day of its week. */
type GoalOccurrence = {
  blockId: string;
  day: string;
  start: Date;
  end: Date;
  status: string;
  /** A session was recorded on it (WI-180). */
  worked?: boolean;
};

/** A goal of a week as the pages read it. */
export type WeekGoalView = {
  id: string;
  /** As read: "Practise Two Sum", "Solve Two Sum independently", or the owner's words. */
  title: string;
  kind: GoalKind;
  /** "problem:<id>" or "lesson:<id>": what Start is given. Null for the owner's own goal. */
  target: string | null;
  href: string | null;
  /** Where it comes from, in words: "Practice", the roadmap's title, or "Your own". */
  source: string;
  category: string | null;
  listed: boolean;
  /** Its place among the week's Big 3 (WI-179): 1 to 3, or null. */
  big: number | null;
  /** It stands for a routine in its week (WI-180): its days are the routine's rows. */
  routine: boolean;
  /** The day it was moved off to a later day (WI-180); it moves so once a week. */
  movedFrom: string | null;
  /** The day it is for while it has no time. */
  day: string | null;
  durationMinutes: number | null;
  /** Units done, of how many; null when the goal is not counted. */
  progress: { done: number; target: number; left: number } | null;
  unit: string | null;
  /** Units logged on `today`. */
  loggedToday: number;
  /** The latest units logged, for the one acknowledgement Today gives. */
  lastLogged: { at: Date; count: number } | null;
  done: boolean;
  completedAt: Date | null;
  settledAt: Date | null;
  /** Continued from an earlier week. */
  carried: boolean;
  ordering: number;
  occurrences: GoalOccurrence[];
};

/**
 * The goals of one week with what is recorded on them. Two statements: the goals with their
 * logged units, and the week's blocks that are their occurrences. A block is an occurrence of
 * the owner's own goal by its link, and of a problem's or item's goal by naming the same
 * problem or item, so nothing has to be linked twice. Never cached: it reads the week's blocks.
 */
export async function weekGoals(
  user: ScheduleUser,
  weekStart: string,
  now = new Date(),
): Promise<WeekGoalView[]> {
  const today = dayKey(now, user.timezone);
  const rows = await db().weekGoal.findMany({
    where: inWeek(user.id, weekStart),
    orderBy: [{ ordering: 'asc' }, { createdAt: 'asc' }],
    include: {
      entries: {
        select: { day: true, count: true, createdAt: true },
        orderBy: { createdAt: 'asc' },
      },
      dsaProblem: { select: { id: true, title: true } },
      roadmapItem: {
        select: {
          id: true,
          title: true,
          roadmapId: true,
          section: true,
          dsaProblemId: true,
          ...HREF_SELECT,
          roadmap: { select: { title: true, key: true, surface: true } },
        },
      },
    },
  });
  if (!rows.length) return [];
  const problems = rows.flatMap((g) =>
    g.dsaProblemId ? [g.dsaProblemId] : [],
  );
  const items = rows.flatMap((g) => (g.roadmapItemId ? [g.roadmapItemId] : []));
  const blocks = await db().timeBlock.findMany({
    where: {
      dailyPlan: {
        userId: user.id,
        date: { gte: date(weekStart), lt: date(shiftDay(weekStart, 7)) },
      },
      status: { not: 'CANCELLED' },
      OR: [
        { weekGoalId: { in: rows.map((g) => g.id) } },
        ...(problems.length ? [{ dsaProblemId: { in: problems } }] : []),
        ...(items.length ? [{ roadmapItemId: { in: items } }] : []),
      ],
    },
    orderBy: { plannedStart: 'asc' },
    select: {
      id: true,
      plannedStart: true,
      plannedEnd: true,
      status: true,
      weekGoalId: true,
      dsaProblemId: true,
      roadmapItemId: true,
      dailyPlan: { select: { date: true } },
      _count: { select: { sessions: true } },
    },
  });
  return rows.map((g) => {
    const kind = goalKind(g);
    const logged = g.entries.reduce((n, e) => n + e.count, 0);
    const progress = kind === 'own' ? goalProgress(g, logged) : null;
    const item = g.roadmapItem;
    return {
      id: g.id,
      title: goalLabel({
        title: g.dsaProblem?.title ?? item?.title ?? g.title,
        dsaProblemId: g.dsaProblemId,
        independent: g.independent,
      }),
      kind,
      target:
        kind === 'problem'
          ? `problem:${g.dsaProblemId}`
          : kind === 'item'
            ? `lesson:${g.roadmapItemId}`
            : null,
      href:
        kind === 'problem'
          ? `/dsa/${g.dsaProblemId}`
          : item
            ? itemHref(item)
            : null,
      source:
        kind === 'problem'
          ? 'Practice'
          : item
            ? item.roadmap.title
            : 'Your own',
      category: g.category,
      listed: g.listed,
      big: g.bigRank,
      routine: g.routineKey != null,
      movedFrom: g.movedFrom ? key(g.movedFrom) : null,
      day: g.day ? key(g.day) : null,
      durationMinutes: g.durationMinutes,
      progress,
      unit: g.targetUnit,
      loggedToday: g.entries
        .filter((e) => key(e.day) === today)
        .reduce((n, e) => n + e.count, 0),
      lastLogged: g.entries.length
        ? {
            at: g.entries[g.entries.length - 1].createdAt,
            count: g.entries[g.entries.length - 1].count,
          }
        : null,
      done: !!g.completedAt,
      completedAt: g.completedAt,
      settledAt: g.settledAt,
      carried: !!g.carriedFromId,
      ordering: g.ordering,
      occurrences: blocks
        .filter((b) =>
          kind === 'own'
            ? b.weekGoalId === g.id
            : kind === 'problem'
              ? b.dsaProblemId === g.dsaProblemId
              : b.roadmapItemId === g.roadmapItemId,
        )
        .map((b) => ({
          blockId: b.id,
          // The day a time is on is its plan's day (WI-167, the final audit's T2-9): the rule
          // Home lists by, so after a timezone change a goal is never on two days.
          day: key(b.dailyPlan.date),
          start: b.plannedStart,
          end: b.plannedEnd,
          status: b.status,
          // Work was recorded on it (WI-180): Done opens before its end.
          worked: b._count.sessions > 0,
        })),
    };
  });
}

/** How a goal of a week that ended stands (WI-157): what the week recorded for it. */
export type GoalOutcome = 'done' | 'carried' | 'dropped' | 'open';

/**
 * The listed goals of the weeks from `from` up to (not including) `before`, each with its
 * outcome, newest week first (WI-157). One statement; it reads the later weeks too, so a goal
 * carried on is told from one dropped. A week with no goals is left out.
 *
 * Done is the `completedAt` recorded when the goal was fulfilled, so reopening a topic later or
 * carrying a goal forward never changes what an earlier week shows. Carried: continued in a
 * later week as its own row, or (WI-156, ARCH-12) settled because the same problem or topic was
 * already a goal of a later week when it was carried. Dropped: settled otherwise. Open: never
 * decided.
 */
export async function weekOutcomes(
  user: ScheduleUser,
  from: string,
  before: string,
) {
  // Every goal is one of its week's since WI-178, older "for one day only" rows too.
  const rows = await db().weekGoal.findMany({
    where: {
      userId: user.id,
      OR: [
        // From the earliest week shown on: the later weeks tell what a goal was carried to.
        { weekStart: { gte: date(from) } },
        // Written by a release before WI-152: for the week after its review's.
        {
          weekStart: null,
          review: { weekStart: { gte: date(shiftDay(from, -7)) } },
        },
      ],
    },
    orderBy: [{ ordering: 'asc' }, { createdAt: 'asc' }],
    select: {
      id: true,
      title: true,
      independent: true,
      weekStart: true,
      completedAt: true,
      settledAt: true,
      createdAt: true,
      dsaProblemId: true,
      roadmapItemId: true,
      dsaProblem: { select: { title: true } },
      roadmapItem: { select: { title: true } },
      carriedTo: { select: { id: true } },
      review: { select: { weekStart: true } },
    },
  });
  const weekOfRow = (g: (typeof rows)[number]) =>
    g.weekStart ? key(g.weekStart) : shiftDay(key(g.review!.weekStart), 7);
  /** The same target was already a goal of a later week when this one was settled. */
  const continued = (g: (typeof rows)[number], week: string) =>
    !!g.settledAt &&
    (!!g.dsaProblemId || !!g.roadmapItemId) &&
    rows.some(
      (o) =>
        weekOfRow(o) > week &&
        +o.createdAt <= +g.settledAt! &&
        (g.dsaProblemId
          ? o.dsaProblemId === g.dsaProblemId
          : o.roadmapItemId === g.roadmapItemId),
    );
  const byWeek = new Map<
    string,
    {
      weekStart: string;
      goals: { id: string; title: string; outcome: GoalOutcome }[];
    }
  >();
  for (const g of rows) {
    const week = weekOfRow(g);
    if (week < from || week >= before) continue;
    const w = byWeek.get(week) ?? { weekStart: week, goals: [] };
    w.goals.push({
      id: g.id,
      title: goalLabel({
        title: g.dsaProblem?.title ?? g.roadmapItem?.title ?? g.title,
        dsaProblemId: g.dsaProblemId,
        independent: g.independent,
      }),
      outcome: g.completedAt
        ? 'done'
        : g.carriedTo || continued(g, week)
          ? 'carried'
          : g.settledAt
            ? 'dropped'
            : 'open',
    });
    byWeek.set(week, w);
  }
  return [...byWeek.values()]
    .sort((a, b) => b.weekStart.localeCompare(a.weekStart))
    .map((w) => {
      const n = (o: GoalOutcome) =>
        w.goals.filter((g) => g.outcome === o).length;
      return {
        ...w,
        total: w.goals.length,
        done: n('done'),
        carried: n('carried'),
        dropped: n('dropped'),
      };
    });
}

/**
 * Earlier weeks' listed goals as counts (WI-152), newest first, for Progress: the eight weeks
 * before `weekStart`, as `weekOutcomes` reads them.
 */
export async function weekHistory(
  user: ScheduleUser,
  weekStart: string,
  weeks = 8,
) {
  const outcomes = await weekOutcomes(
    user,
    shiftDay(weekStart, -7 * weeks),
    weekStart,
  );
  return outcomes.map(({ weekStart, total, done, carried }) => ({
    weekStart,
    total,
    done,
    carried,
  }));
}

/**
 * Goals done per week since `since` (WI-157): the week each was listed for, by its recorded
 * `completedAt`. For "most goals done in a week", one of the bests.
 */
export async function goalsDoneByWeek(user: ScheduleUser, since: string) {
  const rows = await db().weekGoal.findMany({
    where: {
      userId: user.id,
      completedAt: { not: null },
      OR: [
        { weekStart: { gte: date(weekOf(since)) } },
        {
          weekStart: null,
          review: { weekStart: { gte: date(shiftDay(weekOf(since), -7)) } },
        },
      ],
    },
    select: { weekStart: true, review: { select: { weekStart: true } } },
  });
  const byWeek: Record<string, number> = {};
  for (const g of rows) {
    const week = g.weekStart
      ? key(g.weekStart)
      : g.review
        ? shiftDay(key(g.review.weekStart), 7)
        : null;
    if (week) byWeek[week] = (byWeek[week] ?? 0) + 1;
  }
  return byWeek;
}

/**
 * The ticket book (WI-179): every week's Big 3 from `since` on, newest week first, each goal
 * with whether it was done and when. Read from the records; nothing is stored for a ticket.
 */
export async function ticketBook(user: ScheduleUser, since: string) {
  const rows = await db().weekGoal.findMany({
    where: {
      userId: user.id,
      bigRank: { not: null },
      weekStart: { gte: date(weekOf(since)) },
    },
    orderBy: [{ weekStart: 'desc' }, { bigRank: 'asc' }],
    select: {
      id: true,
      title: true,
      weekStart: true,
      completedAt: true,
      dsaProblem: { select: { title: true } },
      roadmapItem: { select: { title: true } },
    },
  });
  const weeks = new Map<
    string,
    { id: string; title: string; completedAt: Date | null }[]
  >();
  for (const r of rows) {
    const w = key(r.weekStart!);
    weeks.set(w, [
      ...(weeks.get(w) ?? []),
      {
        id: r.id,
        title: r.dsaProblem?.title ?? r.roadmapItem?.title ?? r.title,
        completedAt: r.completedAt,
      },
    ]);
  }
  return [...weeks].map(([week, goals]) => ({ week, goals }));
}
