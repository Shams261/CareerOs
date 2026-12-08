import 'server-only';
import { DSA_ROADMAP_KEY, itemHref } from '@/lib/item-href';
import { curriculumTitle } from '@/features/curriculum/copy';
import { ownedApplication } from './owned';
import { db } from '@/server/db';
import { locked, type ScheduleUser } from '@/server/lock';
import type { Prisma } from '@/generated/prisma/client';
import {
  DSA_NAME,
  formatPractice,
  formatSources,
  formatsInput,
  loopFormats,
  type Format,
  type FormatItem,
} from './formats';

/** Interview formats on an application and the owner's material for each (WI-047, WI-132). */
/** The formats this company's loop uses, as the owner ticked them (WI-047). */
export async function saveFormats(user: ScheduleUser, raw: unknown) {
  const { id, formats } = formatsInput.parse(raw);
  return locked(user.id, async (tx) => {
    const app = await ownedApplication(tx, user.id, id);
    return tx.jobApplication.update({
      where: { id: app.id },
      data: { formats: [...new Set(formats)] },
    });
  });
}

/**
 * The curriculum roadmap a format's material lives in (WI-160, ARCH-5; ADR-032): the DSA one
 * by its key; another by its title as the curriculum names it, or "<title> (curriculum)" when
 * the owner had a roadmap of that name (WI-158). Never a roadmap the owner made.
 */
const curriculumRoadmap = (name: string): Prisma.RoadmapWhereInput => ({
  curriculum: true,
  ...(name === DSA_NAME
    ? {
        OR: [
          { key: DSA_ROADMAP_KEY },
          { key: null, title: { in: [name, curriculumTitle(name)] } },
        ],
      }
    : { title: { in: [name, curriculumTitle(name)] } }),
});

/** The curriculum's name for a roadmap the query found, as `FORMAT_PRACTICE` names it. */
const sourceName = (r: { title: string; key: string | null }) =>
  r.key === DSA_ROADMAP_KEY
    ? DSA_NAME
    : r.title.endsWith(' (curriculum)')
      ? r.title.slice(0, -' (curriculum)'.length)
      : r.title;

/**
 * The owner's curriculum items that any of these formats points at (guides and drill sets),
 * in one query, leaving out archived roadmaps. Shared by the loop card and the weekly mix.
 */
export async function formatItems(
  user: ScheduleUser,
  formats: Format[],
): Promise<FormatItem[]> {
  if (!formats.length) return [];
  const { guides, drills } = formatSources([...new Set(formats)]);
  const OR: Prisma.RoadmapItemWhereInput[] = [
    ...guides.map((g) => ({
      slug: g.slug,
      roadmap: curriculumRoadmap(g.roadmap),
    })),
    ...drills.map((d) =>
      d.p0Problems
        ? {
            roadmap: curriculumRoadmap(d.roadmap),
            priority: 1,
            dsaProblemId: { not: null },
          }
        : d.companySection
          ? {
              roadmap: curriculumRoadmap(d.roadmap),
              section: { startsWith: 'Company: ' },
            }
          : {
              roadmap: curriculumRoadmap(d.roadmap),
              ...(d.section ? { section: d.section } : {}),
              ...(d.slugPrefix ? { slug: { startsWith: d.slugPrefix } } : {}),
            },
    ),
  ];
  const rows = await db().roadmapItem.findMany({
    where: {
      userId: user.id,
      roadmap: { archivedAt: null, curriculum: true },
      OR,
    },
    select: {
      id: true,
      roadmapId: true,
      section: true,
      slug: true,
      title: true,
      status: true,
      priority: true,
      ordering: true,
      dsaProblemId: true,
      completedAt: true,
      practiceRole: true,
      roadmap: { select: { title: true, key: true, surface: true } },
    },
  });
  return rows.map(({ roadmap, ...i }) => ({
    ...i,
    // The name the formats match on, whatever the roadmap is called now.
    roadmapTitle: sourceName(roadmap),
    // Where the item opens (WI-147): its Practice lesson while the curriculum is shown there.
    href: itemHref({ ...i, roadmap }),
  }));
}

/**
 * Practise for this loop (WI-047): each format of the application and its upcoming rounds,
 * with the guide item and the next item to work on from the owner's own roadmaps. One query.
 */
export async function loopPractice(
  user: ScheduleUser,
  app: {
    company: string;
    formats: readonly string[];
    rounds: {
      type: string;
      aiPolicy: string;
      status: string;
      scheduledStart: Date;
    }[];
  },
  now = new Date(),
) {
  const loop = loopFormats(app.formats, app.rounds, now);
  if (!loop.length) return [];
  const items = await formatItems(
    user,
    loop.map((l) => l.format),
  );
  return loop.map((l) => ({
    ...l,
    ...formatPractice(l.format, items, app.company),
  }));
}
