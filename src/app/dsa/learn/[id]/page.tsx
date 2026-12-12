import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { areaGate, areaOffTitle, type AreaOwner } from '@/features/areas/gate';
import { PageShortcuts } from '@/components/shortcuts';
import { BAR_TITLE, PAGE_TITLE_LONG } from '@/components/bar-title';
import { runningSession } from '@/features/execution/page-data';
import {
  patternLessons,
  roadmapHead,
  roadmapSectionNames,
} from '@/features/roadmap/service';
import { grillState } from '@/features/roadmap/page-data';
import {
  DEFAULT_SCENARIOS,
  promptChoices,
  type Scenario,
} from '@/features/roadmap/prompt';
import {
  itemCards,
  itemRows,
  itemWeekGoals,
  weekChoices,
} from '@/features/roadmap/rows';
import { ItemList } from '@/features/roadmap/item-list';
import { lessonPage, lessonSessionEnded } from '@/features/dsa/page-data';
import {
  lessonOrder,
  patternLabel,
  patternMeta,
} from '@/features/dsa/manifest';
import { dayKey } from '@/lib/time';
import { addressId } from '@/lib/validation';
import { linkProps } from '@/components/ui/button-class';

/**
 * The lesson, its roadmap's own row and the pattern's lessons only (WI-158, ARCH-7: the page
 * read every item of the DSA roadmap, with its text, for one pattern).
 */
async function load(user: AreaOwner, asked: string) {
  // WI-166: an address that cannot be an id (a NUL byte, say) is not found, unread.
  const id = addressId(asked);
  const lesson = id ? await lessonPage(user, id) : null;
  // Not the owner's, not a lesson of the DSA curriculum, or gone: a 404 (WI-090).
  if (!lesson) notFound();
  const [roadmap, items] = await Promise.all([
    roadmapHead(user, lesson.roadmapId),
    patternLessons(user, lesson.roadmapId, lesson),
  ]);
  if (!roadmap) notFound();
  return { user, lesson, roadmap, items };
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  // Practice off (WI-154): the tab says so, and nothing is read.
  const gate = await areaGate('practice');
  if (gate.off) return areaOffTitle('practice');
  const { id } = await params;
  const { lesson, items } = await load(gate.user, id);
  const item = items.find((i) => i.id === lesson.id);
  const topic = item?.dsaTopic ? patternLabel(item.dsaTopic.name) : null;
  return { title: `${topic ?? item?.title ?? 'Lesson'} · Practice` };
}

/**
 * A pattern's lessons inside Practice (WI-147), as one calm checklist since WI-155: the page is
 * titled by the pattern (Foundations holds all its topics here) and each lesson opens in place
 * to what it is for and its actions. The lessons stay the DSA curriculum's own RoadmapItem rows;
 * marking one done changes that item only and never records a coding attempt. After a lesson's
 * session (`?block=`) its row asks whether it is done.
 */
export default async function Lesson({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ block?: string }>;
}) {
  // Practice off (WI-154): decided before any loader, so nothing is read or sent.
  const gate = await areaGate('practice');
  if (gate.off) return gate.off;
  const { id } = await params;
  const block = addressId((await searchParams).block);
  const {
    user,
    lesson,
    roadmap,
    items: lessonsOfPattern,
  } = await load(gate.user, id);
  const today = dayKey(new Date(), user.timezone);
  const ids = lessonsOfPattern.map((i) => i.id);
  const [grill, sections, running, ended, week, cards] = await Promise.all([
    grillState(user, roadmap.studyAi),
    roadmapSectionNames(user, roadmap.id),
    runningSession(user),
    lessonSessionEnded(user, block, lesson.id),
    itemWeekGoals(user, ids),
    itemCards(user, ids),
  ]);
  const scenarios = (roadmap.scenarios as Scenario[] | null)?.length
    ? (roadmap.scenarios as Scenario[])
    : DEFAULT_SCENARIOS;
  const items = [...lessonsOfPattern].sort(
    (a, b) => lessonOrder(a.slug, a.ordering) - lessonOrder(b.slug, b.ordering),
  );
  const current = items.find((i) => i.id === lesson.id) ?? null;
  const topic = current?.dsaTopic ?? null;
  const done = items.filter((i) => i.status === 'DONE').length;
  const phase = (
    topic ? (patternMeta(topic.name)?.lessons ?? 'ESSENTIALS') : 'ESSENTIALS'
  ).toLowerCase();
  const home = topic
    ? `/dsa?phase=${phase}&p=${topic.id}#p-${topic.id}`
    : '/dsa';
  // One row for a lesson and a roadmap item (WI-159): the same builder and the same list.
  const rows = itemRows({
    user,
    items,
    roadmap,
    today,
    grill: !!grill,
    week,
    cards,
  });
  const name = topic ? patternLabel(topic.name) : (current?.title ?? 'Lesson');
  return (
    <>
      <PageShortcuts
        shortcuts={[
          { key: 'j', label: 'Next lesson', press: 'row-next' },
          { key: 'k', label: 'Previous lesson', press: 'row-prev' },
          { key: 'd', label: 'Mark the open lesson done', press: 'row-done' },
          { key: 'c', label: 'Copy the study prompt', press: 'row-copy' },
          { key: 'Escape', label: 'Close the open lesson', press: 'row-close' },
        ]}
      />
      <header className={BAR_TITLE}>
        <Link
          prefetch={false}
          {...linkProps(
            'inline-flex min-h-10 items-center gap-1 text-[14px] no-underline hover:underline',
          )}
          href={home}
        >
          <ArrowLeft size={14} aria-hidden="true" /> Practice
        </Link>
      </header>
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h1 className={PAGE_TITLE_LONG}>{name}</h1>
        <p className="m-0 text-[0.95rem] text-meta" data-ui="lesson-facts">
          {done} of {items.length} done
        </p>
      </div>
      <ItemList
        key={lesson.id}
        rows={rows}
        openId={lesson.id}
        asking={ended ? lesson.id : null}
        grill={grill}
        prompt={{
          roadmap: roadmap.title,
          template: roadmap.promptTemplate,
          ...promptChoices(scenarios),
        }}
        channel="practice-lessons"
        canStart={!running}
        days={weekChoices(today)}
        sections={sections}
        roadmapId={null}
        // Up next is Practice's Next: the first lesson not done that is not a reading (T1-11).
        nextRule="order"
      />
    </>
  );
}
