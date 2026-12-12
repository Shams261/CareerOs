import 'server-only';
import { db } from '@/server/db';
import { dayKey, minutes } from '@/lib/time';
import { memo } from '@/server/memo';
import type { ScheduleUser } from '@/server/lock';
import { DSA_ROADMAP_KEY, HREF_SELECT, itemHref } from '@/lib/item-href';
import { SESSION_FOR_SELECT } from './domain';
import { lessonOrder } from './manifest';
import { nextAction } from './recommend';
import { dsaSnapshot } from './service';

/** The tab's name for a problem; null when it is not the owner's (WI-090). */
export const problemName = (user: ScheduleUser, id: string) =>
  memo(user.id, `problem-name:${id}`, () =>
    db().dsaProblem.findFirst({
      where: { id, userId: user.id },
      select: { title: true },
    }),
  );

/** A problem page's reads; null when the problem is not the owner's (WI-129). */
export async function problemPage(
  user: ScheduleUser,
  id: string,
  from: string | undefined,
) {
  const p = await db().dsaProblem.findFirst({
    where: { id, userId: user.id },
    include: { topic: true, resources: true },
  });
  if (!p) return null;
  const [topics, origin, running, imported] = await Promise.all([
    db().dsaTopic.findMany({ orderBy: [{ ordering: 'asc' }, { name: 'asc' }] }),
    // The roadmap item this problem stands for: the one the owner came from, else the first.
    db().roadmapItem.findFirst({
      where: {
        userId: user.id,
        dsaProblemId: p.id,
        ...(from ? { id: from } : {}),
      },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        title: true,
        section: true,
        roadmapId: true,
        scope: true,
        checkpoint: true,
        priority: true,
        estimateMinutes: true,
        references: true,
        notes: true,
        url: true,
        practiceRole: true,
        roadmap: {
          select: {
            title: true,
            promptTemplate: true,
            scenarios: true,
            key: true,
            surface: true,
            // Ask Rumi in the problem's ⋯ follows the roadmap's Study AI (WI-155).
            studyAi: true,
          },
        },
      },
    }),
    // The running session with what its block is for (WI-154): its minutes are offered here
    // only when it is this problem's time.
    db().actualSession.findFirst({
      where: { userId: user.id, endedAt: null },
      select: { startedAt: true, ...SESSION_FOR_SELECT },
    }),
    // From the imported curriculum: Hide, not Delete, since an import brings it back (WI-060).
    db().roadmapItem.count({
      where: { userId: user.id, dsaProblemId: p.id, slug: { not: null } },
    }),
  ]);
  return { p, topics, origin, running, imported };
}

/**
 * The DSA curriculum's lessons, read through the roadmap's key (WI-147): every item that is
 * not a question reference. They stay RoadmapItem rows; Practice only presents them.
 */
export const practiceLessons = (user: ScheduleUser) =>
  memo(user.id, 'practice-lessons', async () => {
    const roadmap = await db().roadmap.findFirst({
      where: { userId: user.id, key: DSA_ROADMAP_KEY },
      select: {
        id: true,
        title: true,
        surface: true,
        promptTemplate: true,
        items: {
          where: { practiceRole: { not: null, notIn: ['QUESTION'] } },
          orderBy: { ordering: 'asc' },
          select: {
            id: true,
            slug: true,
            title: true,
            section: true,
            status: true,
            practiceRole: true,
            dsaTopicId: true,
            ordering: true,
            estimateMinutes: true,
            nextRevisionAt: true,
            scope: true,
          },
        },
      },
    });
    return roadmap;
  });

/** The curriculum's lessons as the workspace and the next rule read them (WI-147). */
export const lessonRows = (
  curriculum: Awaited<ReturnType<typeof practiceLessons>>,
) =>
  (curriculum?.items ?? []).map((l) => ({
    ...l,
    role: l.practiceRole!,
    topicId: l.dsaTopicId,
    ordering: lessonOrder(l.slug, l.ordering),
  }));

/**
 * What Practice offers next without today's goals (ADR-038): due revision, then the current
 * study's next lesson or problem. The Goal page's suggestion reads it.
 */
export async function practiceNext(user: ScheduleUser, now = new Date()) {
  const [
    { problems, topics, currentTopic, currentPhase, completed },
    curriculum,
  ] = await Promise.all([dsaSnapshot(user), practiceLessons(user)]);
  return nextAction({
    problems,
    topics,
    lessons: lessonRows(curriculum),
    currentTopicId: currentTopic?.id ?? null,
    currentPhase,
    completed,
    day: dayKey(now, user.timezone),
  });
}

/**
 * Where a roadmap item lives now (WI-147): a question reference is its canonical problem, a
 * lesson of the DSA curriculum is its Practice lesson, anything else is its roadmap week.
 * Null when the item is not the owner's.
 */
export async function itemDestination(user: ScheduleUser, id: string) {
  const item = await db().roadmapItem.findFirst({
    where: { id, userId: user.id },
    select: {
      id: true,
      section: true,
      roadmapId: true,
      dsaProblemId: true,
      ...HREF_SELECT,
    },
  });
  return item ? itemHref(item) : null;
}

/** One pattern's lessons for the lesson page; null when the item is not a Practice lesson. */
/** A lesson of the DSA curriculum; memoized, so the tab title and the page read it once (WI-158). */
export const lessonPage = (user: ScheduleUser, id: string) =>
  memo(user.id, `lesson:${id}`, () =>
    db().roadmapItem.findFirst({
      where: {
        id,
        userId: user.id,
        practiceRole: { not: null, notIn: ['QUESTION'] },
        roadmap: { key: DSA_ROADMAP_KEY },
      },
      select: { id: true, roadmapId: true, dsaTopicId: true, section: true },
    }),
  );

/**
 * The session just finished for this problem (WI-149): the block Focus came from, when it is
 * the owner's and was for this problem, with the minutes it recorded. Null otherwise, so a
 * made-up or foreign block id shows nothing; null too once an attempt on this problem is
 * logged with it, so a reload of the address never offers the same minutes twice. An attempt
 * on another problem never spends them (WI-154).
 */
export async function finishedSession(
  user: ScheduleUser,
  blockId: string | undefined,
  problemId: string,
) {
  if (!blockId) return null;
  const block = await db().timeBlock.findFirst({
    where: {
      id: blockId,
      dailyPlan: { userId: user.id },
      dsaProblemId: problemId,
    },
    select: {
      id: true,
      sessions: {
        where: { endedAt: { not: null } },
        select: {
          startedAt: true,
          endedAt: true,
          _count: { select: { dsaAttempts: { where: { problemId } } } },
        },
      },
    },
  });
  if (!block?.sessions.length) return null;
  if (block.sessions.some((x) => x._count.dsaAttempts)) return null;
  return {
    blockId: block.id,
    minutes: Math.max(
      1,
      block.sessions.reduce((n, x) => n + minutes(x.startedAt, x.endedAt!), 0),
    ),
  };
}

/**
 * Today's work that names a Practice problem or lesson (WI-152): the open goals on today's
 * list with what is recorded on each, and today's goals without a time. It feeds the one
 * recommendation, so it is never cached: it reads the day's goals and the running session.
 */
export async function practiceDay(user: ScheduleUser, now: Date) {
  const today = new Date(dayKey(now, user.timezone));
  const lesson = { roadmap: { key: DSA_ROADMAP_KEY }, dsaProblemId: null };
  const [blocks, goals] = await Promise.all([
    db().timeBlock.findMany({
      where: {
        dailyPlan: { userId: user.id, date: today },
        status: { in: ['PLANNED', 'IN_PROGRESS'] },
        OR: [{ dsaProblemId: { not: null } }, { roadmapItem: lesson }],
      },
      orderBy: { plannedStart: 'asc' },
      select: {
        id: true,
        plannedStart: true,
        dsaProblemId: true,
        roadmapItemId: true,
        dsaProblem: { select: { title: true } },
        roadmapItem: { select: { title: true } },
        sessions: { select: { startedAt: true, endedAt: true } },
      },
    }),
    db().weekGoal.findMany({
      where: {
        userId: user.id,
        day: today,
        completedAt: null,
        settledAt: null,
        OR: [{ dsaProblemId: { not: null } }, { roadmapItem: lesson }],
      },
      orderBy: [{ ordering: 'asc' }, { createdAt: 'asc' }],
      select: {
        dsaProblemId: true,
        roadmapItemId: true,
        dsaProblem: { select: { title: true } },
        roadmapItem: { select: { title: true } },
      },
    }),
  ]);
  const target = (r: {
    dsaProblemId: string | null;
    roadmapItemId: string | null;
    dsaProblem: { title: string } | null;
    roadmapItem: { title: string } | null;
  }) =>
    r.dsaProblemId
      ? {
          kind: 'problem' as const,
          id: r.dsaProblemId,
          title: r.dsaProblem?.title ?? '',
        }
      : {
          kind: 'lesson' as const,
          id: r.roadmapItemId!,
          title: r.roadmapItem?.title ?? '',
        };
  const timed = blocks.map((b) => ({
    ...target(b),
    blockId: b.id,
    start: b.plannedStart,
    running: b.sessions.some((x) => !x.endedAt),
    // Paused (WI-154): a session recorded and none running, even one shorter than a minute.
    paused: b.sessions.length > 0 && b.sessions.every((x) => x.endedAt),
    recorded: b.sessions.reduce(
      (n, x) => n + (x.endedAt ? minutes(x.startedAt, x.endedAt) : 0),
      0,
    ),
  }));
  // A goal that already has a time today is on the list above; it is not offered twice.
  const onList = new Set(timed.map((t) => `${t.kind}:${t.id}`));
  return {
    blocks: timed,
    untimed: goals.map(target).filter((t) => !onList.has(`${t.kind}:${t.id}`)),
  };
}

/**
 * A lesson's session just ended (WI-155): the block Focus came from is the owner's, was for
 * this lesson and has a finished session, so the lesson asks "Done with this lesson?". A
 * made-up or foreign block id asks nothing.
 */
export async function lessonSessionEnded(
  user: ScheduleUser,
  blockId: string | undefined,
  lessonId: string,
) {
  if (!blockId) return false;
  const found = await db().timeBlock.count({
    where: {
      id: blockId,
      dailyPlan: { userId: user.id },
      roadmapItemId: lessonId,
      sessions: { some: { endedAt: { not: null } } },
    },
  });
  return found > 0;
}
