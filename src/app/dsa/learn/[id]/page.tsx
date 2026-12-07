import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { areaGate, areaOffTitle, type AreaOwner } from '@/features/areas/gate';
import { PageShortcuts } from '@/components/shortcuts';
import { BAR_TITLE } from '@/components/bar-title';
import { StartTarget } from '@/features/quicklog/start-button';
import { runningSession } from '@/features/execution/page-data';
import { ItemForm, LinkOptionsProvider } from '@/features/roadmap/item-form';
import { StudyPrompt } from '@/features/roadmap/study-prompt';
import { roadmapDetail } from '@/features/roadmap/service';
import { weekPageReads } from '@/features/roadmap/page-data';
import {
  DEFAULT_SCENARIOS,
  revisionState,
  type Reference,
  type Scenario,
} from '@/features/roadmap/domain';
import { lessonPage, lessonSessionEnded } from '@/features/dsa/page-data';
import {
  lessonOrder,
  patternLabel,
  patternMeta,
} from '@/features/dsa/manifest';
import {
  LessonList,
  type LessonSlots,
  type LessonView,
} from '@/features/dsa/lesson-list';
import { sourcePlan } from '@/features/listen/domain';
import { budgetLine } from '@/features/ai/domain';
import { isTestNamed } from '@/lib/test-data';
import { dayKey } from '@/lib/time';
import { linkProps } from '@/components/ui/button-class';

async function load(user: AreaOwner, id: string) {
  const lesson = await lessonPage(user, id);
  // Not the owner's, not a lesson of the DSA curriculum, or gone: a 404 (WI-090).
  if (!lesson) notFound();
  const roadmap = await roadmapDetail(user, lesson.roadmapId);
  if (!roadmap) notFound();
  return { user, lesson, roadmap };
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
  const { lesson, roadmap } = await load(gate.user, id);
  const item = roadmap.items.find((i) => i.id === lesson.id);
  const topic = item?.dsaTopic ? patternLabel(item.dsaTopic.name) : null;
  return { title: `${topic ?? item?.title ?? 'Lesson'} · Practice` };
}

/** A scope as one short paragraph: its bullet lines joined. */
const paragraph = (scope: string | null) =>
  scope
    ?.split(/\n+/)
    .map((line) => line.replace(/^\s*[-•*]\s*/, '').trim())
    .filter(Boolean)
    .join(' ') || null;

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
  const { block } = await searchParams;
  const { user, lesson, roadmap } = await load(gate.user, id);
  const today = dayKey(new Date(), user.timezone);
  const [{ links, ai }, running, ended] = await Promise.all([
    weekPageReads(user, roadmap),
    runningSession(user),
    lessonSessionEnded(user, block, lesson.id),
  ]);
  const grill =
    ai && ai.configured && ai.enabled && !ai.blocked
      ? { budget: budgetLine(ai.spent, ai.limit) }
      : null;
  const scenarios = (roadmap.scenarios as Scenario[] | null)?.length
    ? (roadmap.scenarios as Scenario[])
    : DEFAULT_SCENARIOS;
  const items = roadmap.items
    .filter(
      (i) =>
        i.practiceRole &&
        i.practiceRole !== 'QUESTION' &&
        (lesson.dsaTopicId
          ? i.dsaTopicId === lesson.dsaTopicId
          : i.id === lesson.id),
    )
    .sort(
      (a, b) =>
        lessonOrder(a.slug, a.ordering) - lessonOrder(b.slug, b.ordering),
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
  const sections = [...roadmap.sections.keys()];
  const lessons: LessonView[] = items.map((item) => {
    const references = (item.references as Reference[] | null) ?? [];
    const revision = revisionState(item, today);
    const offered = !!grill && !isTestNamed(item.title, roadmap.title);
    return {
      id: item.id,
      title: item.title,
      status: item.status,
      reading: item.practiceRole === 'RESOURCE',
      readHref: item.url ?? references[0]?.url ?? null,
      checkpoint: item.checkpoint,
      scope: paragraph(item.scope),
      notes: item.notes,
      asked: item.askedInInterview,
      askedNote: item.askedNote,
      revise: revision === 'due' || revision === 'overdue',
      study: {
        id: item.id,
        title: item.title,
        scope: item.scope,
        checkpoint: item.checkpoint,
        references: item.references,
      },
      grillable: offered,
      listenable: offered && sourcePlan(item.references).fetch.length > 0,
    };
  });
  // The server draws each lesson's Start, prompt and edit form; the list only places them.
  const slots: Record<string, LessonSlots> = Object.fromEntries(
    items.map((item) => [
      item.id,
      {
        // A session running elsewhere: no Start that would only be refused (ARCH-10).
        start: running ? null : (
          <StartTarget target={`lesson:${item.id}`} title={item.title} />
        ),
        prompt: (
          <StudyPrompt
            card
            title="Copy the study prompt"
            roadmap={{ title: roadmap.title }}
            template={roadmap.promptTemplate}
            scenarios={scenarios}
            storageKey={`silsila-scenario:${roadmap.id}`}
            item={{
              title: item.title,
              section: item.section,
              scope: item.scope,
              checkpoint: item.checkpoint,
              priority: item.priority,
              estimateMinutes: item.estimateMinutes,
              references: (item.references as Reference[] | null) ?? [],
              notes: item.notes,
              url: item.url,
            }}
          />
        ),
        edit: (
          <LinkOptionsProvider links={links}>
            <ItemForm item={item} sections={sections} />
          </LinkOptionsProvider>
        ),
      },
    ]),
  );
  const name = topic ? patternLabel(topic.name) : (current?.title ?? 'Lesson');
  return (
    <>
      <PageShortcuts
        shortcuts={[
          { key: 'j', label: 'Next lesson', press: 'row-next' },
          { key: 'k', label: 'Previous lesson', press: 'row-prev' },
          {
            key: 'd',
            label: 'Mark the open lesson done (or revised)',
            press: 'row-done',
          },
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
        <h1 className="m-0 text-[2rem] leading-tight phone:text-[1.6rem]">
          {name}
        </h1>
        <p className="m-0 text-[0.95rem] text-meta" data-ui="lesson-facts">
          {done} of {items.length} done
        </p>
      </div>
      <LessonList
        key={lesson.id}
        lessons={lessons}
        slots={slots}
        openId={lesson.id}
        asking={ended ? lesson.id : null}
        grill={grill}
      />
    </>
  );
}
