import 'server-only';
import { db } from '@/server/db';
import type { ScheduleUser } from '@/server/lock';
import { memo } from '@/server/memo';
import { weekDays, weekOf } from '@/lib/day';
import { dayKey, weekdayDate } from '@/lib/time';
import { problemHref, shownTitle } from '@/lib/item-href';
import { isTestNamed } from '@/lib/test-data';
import type { RoadmapItem } from '@/generated/prisma/client';
import { sourcePlan } from '@/features/listen/domain';
import { areasOf, hrefShown, type AreaFlags } from '@/features/areas/domain';
import type { Reference } from './prompt';
import { webUrl } from './web-link';
import { itemLadder, itemStateText, type RevisingRoadmap } from './ladder';
import {
  kindBadge,
  linkTitle,
  coversLine,
  scopeLines,
  startLength,
  weekLabel,
} from './week-items-domain';
import type { ItemRow } from './item-list';

/**
 * A part's items, or a Practice pattern's lessons, as the shared rows draw them (WI-159): one
 * builder for both pages, so a roadmap item and a lesson look and behave the same.
 */
type RowItem = RoadmapItem & {
  learningTopic: {
    id: string;
    title: string;
    subject: { name: string };
  } | null;
  dsaProblem: { id: string } | null;
};

/**
 * This week's goals that are these items (WI-159, the owner's decision 4): the row says
 * "This week · Tue" (the goal's day, or the day of its first time) or "This week".
 */
export async function itemWeekGoals(
  user: ScheduleUser,
  itemIds: string[],
  now = new Date(),
) {
  if (!itemIds.length) return new Map<string, { label: string }>();
  const week = weekOf(dayKey(now, user.timezone));
  const goals = await db().weekGoal.findMany({
    where: {
      userId: user.id,
      weekStart: new Date(week),
      roadmapItemId: { in: itemIds },
    },
    select: {
      roadmapItemId: true,
      day: true,
      blocks: {
        orderBy: { plannedStart: 'asc' },
        take: 1,
        select: { dailyPlan: { select: { date: true } } },
      },
    },
  });
  return new Map(
    goals.map((g) => {
      const on = g.day ?? g.blocks[0]?.dailyPlan.date ?? null;
      return [
        g.roadmapItemId!,
        { label: weekLabel(on ? on.toISOString().slice(0, 10) : null) },
      ];
    }),
  );
}

/** Kept Grill Me cards of these items (WI-031), for Details. */
export const itemCards = (user: ScheduleUser, itemIds: string[]) =>
  itemIds.length
    ? db().revisionCard.findMany({
        where: { userId: user.id, roadmapItemId: { in: itemIds } },
        orderBy: { createdAt: 'asc' },
        select: {
          id: true,
          roadmapItemId: true,
          question: true,
          change: true,
          points: true,
        },
      })
    : Promise.resolve([]);

/** The days Add to this week offers: today to Sunday, "Tue 8 Dec". */
export const weekChoices = (today: string) =>
  weekDays(today)
    .filter((d) => d >= today)
    .map((d) => ({ value: d, label: weekdayDate(d) }));

/** A scope line that names a Practice lesson by its words, not a link, is left out (Z). */
const shownScope = (scope: string | null) =>
  scopeLines(scope).filter((l) => !/^warm-up:/i.test(l));

export function itemRows({
  user,
  items,
  roadmap,
  today,
  grill,
  week,
  cards,
}: {
  user: ScheduleUser & AreaFlags;
  items: RowItem[];
  roadmap: RevisingRoadmap & { title: string };
  today: string;
  /** Grill Me is offered for this roadmap (its Study AI and the owner's AI). */
  grill: boolean;
  week: Map<string, { label: string }>;
  cards: Awaited<ReturnType<typeof itemCards>>;
}): ItemRow[] {
  const areas = areasOf(user);
  return items.map((item) => {
    const references = (
      Array.isArray(item.references) ? item.references : []
    ) as Reference[];
    const reading = item.practiceRole === 'RESOURCE';
    const ladder = itemLadder(item, roadmap, today, user.timezone);
    const testNamed = isTestNamed(item.title, roadmap.title);
    const practice = item.dsaProblem
      ? problemHref({ id: item.id, dsaProblemId: item.dsaProblem.id })
      : null;
    return {
      id: item.id,
      title: shownTitle(item.title),
      status: item.status,
      reading,
      // Only an http(s) address is ever a link (WI-167, SEC-6): any other is plain text.
      readHref: webUrl(item.url) ?? webUrl(references[0]?.url),
      checkpoint: item.checkpoint,
      covers: item.dsaProblem ? null : coversLine(shownScope(item.scope)),
      links: [
        ...(item.url
          ? [
              {
                href: webUrl(item.url),
                label: webUrl(item.url) ? linkTitle(item.url) : item.url,
                under: webUrl(item.url)
                  ? item.url.replace(/^https?:\/\/(www\.)?/, '')
                  : null,
                kind: 'Open',
              },
            ]
          : []),
        ...references
          .filter((r) => r.url !== item.url)
          .map((r) => ({
            href: webUrl(r.url),
            label: String(r.label ?? r.url ?? ''),
            under: r.kind ?? null,
            kind: kindBadge(r.kind) === 'VIDEO' ? 'Watch' : 'Open',
          })),
      ],
      learn: item.learningTopic
        ? {
            href: `/learn/topics/${item.learningTopic.id}`,
            label: `${item.learningTopic.subject.name} — ${item.learningTopic.title}`,
          }
        : null,
      notes: item.notes,
      asked: item.askedInInterview,
      askedNote: item.askedNote,
      problem: practice
        ? { href: hrefShown(practice, areas) ? practice : null }
        : null,
      state: itemStateText(item, ladder, today, user.timezone),
      ladder: ladder
        ? ladder.steps.map((s) => ({
            n: s.n,
            day: weekdayDate(s.day),
            done: s.done,
            due: s.due,
          }))
        : null,
      due: !!ladder?.dueStep,
      week: week.get(item.id) ?? null,
      study: {
        id: item.id,
        title: item.title,
        scope: item.scope,
        checkpoint: item.checkpoint,
        references: item.references,
      },
      grillable: grill && !testNamed,
      listenable:
        grill && !testNamed && sourcePlan(item.references).fetch.length > 0,
      prompt: {
        title: item.title,
        section: item.section,
        scope: item.scope,
        checkpoint: item.checkpoint,
        priority: item.priority,
        estimateMinutes: item.estimateMinutes,
        references,
        notes: item.notes,
        url: item.url,
      },
      minutes: startLength(item.estimateMinutes),
      cards: cards
        .filter((c) => c.roadmapItemId === item.id)
        .map((c) => ({
          id: c.id,
          question: c.question,
          change: c.change,
          points: c.points,
        })),
      edit: {
        id: item.id,
        roadmapId: item.roadmapId,
        title: item.title,
        section: item.section,
        kind: item.kind,
        priority: item.priority,
        estimateMinutes: item.estimateMinutes,
        url: item.url,
        askedNote: item.askedNote,
        scope: item.scope,
        checkpoint: item.checkpoint,
        references: item.references,
        notes: item.notes,
        sourceRef: item.sourceRef,
        learningTopicId: item.learningTopicId,
        dsaTopicId: item.dsaTopicId,
        dsaProblemId: item.dsaProblemId,
      },
    };
  });
}

/**
 * The block a part's page came back to from Focus (WI-159): the owner's, for an item of this
 * roadmap, with a finished session. Its item asks "Done with this lesson?".
 */
export async function itemSessionEnded(
  user: ScheduleUser,
  blockId: string | undefined,
  roadmapId: string,
) {
  if (!blockId) return null;
  const block = await db().timeBlock.findFirst({
    where: {
      id: blockId,
      dailyPlan: { userId: user.id },
      roadmapItem: { roadmapId, userId: user.id },
      sessions: { some: { endedAt: { not: null } } },
    },
    select: { roadmapItemId: true },
  });
  return block?.roadmapItemId ?? null;
}

/** A memo key's helper, so Find an item on /roadmap reads the titles once a request. */
export const findItems = (user: ScheduleUser, q: string) =>
  memo(user.id, `roadmap-find:${q.toLowerCase()}`, () =>
    db().roadmapItem.findMany({
      where: {
        userId: user.id,
        title: { contains: q, mode: 'insensitive' },
        roadmap: { archivedAt: null, surface: 'ROADMAP' },
      },
      orderBy: [{ roadmapId: 'asc' }, { section: 'asc' }, { ordering: 'asc' }],
      take: 40,
      select: {
        id: true,
        title: true,
        section: true,
        status: true,
        roadmapId: true,
        roadmap: { select: { title: true } },
      },
    }),
  );
