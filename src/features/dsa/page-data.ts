import 'server-only';
import { db } from '@/server/db';
import { minutes } from '@/lib/time';
import { memo } from '@/server/memo';
import type { ScheduleUser } from '@/server/lock';
import { DSA_ROADMAP_KEY, HREF_SELECT, itemHref } from '@/lib/item-href';
import { dsaSnapshot } from './service';
import { lessonOrder, patternLabel } from './manifest';
import { chooseView, practiceWorkspace } from './workspace';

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
    include: {
      topic: true,
      resources: true,
      attempts: { orderBy: [{ attemptedAt: 'desc' }, { id: 'desc' }] },
    },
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
          },
        },
      },
    }),
    db().actualSession.findFirst({
      where: { userId: user.id, endedAt: null },
      select: { startedAt: true, category: true },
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

/** Ids of the problems the owner has solved on their own at least once (WI-147). */
export const solvedIndependently = (user: ScheduleUser) =>
  memo(user.id, 'dsa-solved', async () =>
    (
      await db().dsaAttempt.findMany({
        where: { userId: user.id, solvedIndependently: 'YES' },
        distinct: ['problemId'],
        select: { problemId: true },
      })
    ).map((a) => a.problemId),
  );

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
export async function lessonPage(user: ScheduleUser, id: string) {
  const item = await db().roadmapItem.findFirst({
    where: {
      id,
      userId: user.id,
      practiceRole: { not: null, notIn: ['QUESTION'] },
      roadmap: { key: DSA_ROADMAP_KEY },
    },
    select: { id: true, roadmapId: true, dsaTopicId: true, section: true },
  });
  return item;
}

/**
 * The session just finished for this problem (WI-149): the block Focus came from, when it is
 * the owner's and was for this problem, with the minutes it recorded. Null otherwise, so a
 * made-up or foreign block id shows nothing; null too once an attempt is logged with it, so a
 * reload of the address never offers the same minutes twice.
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
          _count: { select: { dsaAttempts: true } },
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
 * The one next thing in Practice, for Today's "Now" (WI-150): the next lesson not done, then
 * the next problem not tried, in the phase this browser has open (Essentials by default).
 * Built from the same snapshots and the same view model as Practice, so the two never differ.
 */
export async function practiceNext(
  user: ScheduleUser,
  day: string,
  remembered: string | undefined,
) {
  const [{ problems, topics, currentTopic }, curriculum, solved] =
    await Promise.all([
      dsaSnapshot(user),
      practiceLessons(user),
      solvedIndependently(user),
    ]);
  const lessons = (curriculum?.items ?? []).map((l) => ({
    ...l,
    role: l.practiceRole!,
    topicId: l.dsaTopicId,
    ordering: lessonOrder(l.slug, l.ordering),
  }));
  const phased = problems.some((p) => p.phase) || lessons.length > 0;
  const ws = practiceWorkspace({
    problems,
    topics,
    lessons,
    solved: new Set(solved),
    currentTopicId: currentTopic?.id ?? null,
    day,
    view: chooseView(undefined, remembered, phased),
  });
  return ws.next
    ? {
        kind: ws.next.kind,
        id: ws.next.id,
        title: ws.next.title,
        pattern: patternLabel(ws.next.topic.name),
        href:
          ws.next.kind === 'lesson'
            ? `/dsa/learn/${ws.next.id}`
            : `/dsa/${ws.next.id}`,
        due: ws.due.problems.length + ws.due.lessons.length,
      }
    : null;
}
