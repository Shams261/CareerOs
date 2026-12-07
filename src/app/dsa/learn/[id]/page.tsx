import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { areaGate, areaOffTitle, type AreaOwner } from '@/features/areas/gate';
import { PageShortcuts } from '@/components/shortcuts';
import { PendingRegion } from '@/components/pending-region';
import { PanelButton, SidePanel } from '@/components/side-panel';
import { ScheduleTargetForm } from '@/features/schedule/target-form';
import { StartTarget } from '@/features/quicklog/start-button';
import { AddToWeek } from '@/features/week/add-form';
import { revisionContext } from '@/features/attention/domain';
import { LinkOptionsProvider } from '@/features/roadmap/item-form';
import { WeekItems, type Row } from '@/features/roadmap/week-items';
import { roadmapDetail } from '@/features/roadmap/service';
import { weekPageReads } from '@/features/roadmap/page-data';
import {
  DEFAULT_SCENARIOS,
  revisionDay,
  revisionState,
  type Scenario,
} from '@/features/roadmap/domain';
import { lessonPage } from '@/features/dsa/page-data';
import {
  lessonOrder,
  patternLabel,
  patternMeta,
} from '@/features/dsa/manifest';
import { sourcePlan } from '@/features/listen/domain';
import { budgetLine } from '@/features/ai/domain';
import { isTestNamed } from '@/lib/test-data';
import { dayKey, shortDate } from '@/lib/time';
import { formatInTimeZone } from 'date-fns-tz';
import { buttonProps, linkProps } from '@/components/ui/button-class';
import {
  ROADMAP_HEAD,
  TODAY_HEAD_ACTIONS,
  TODAY_HEAD_ROW,
  TODAY_TITLE,
  WEEK_HEAD,
  WEEK_HEAD_FACTS,
  WEEK_REGION,
  ui,
} from '@/components/ui/classes';

const dateLabel = (d: Date) =>
  formatInTimeZone(new Date(`${revisionDay(d)}T12:00:00Z`), 'UTC', 'd MMM');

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
  return { title: `${item?.title ?? 'Lesson'} · Practice` };
}

/**
 * A pattern's lessons inside Practice (WI-147). The lessons are the DSA curriculum's own
 * RoadmapItem rows, shown with the roadmap's item rows: notes, references, the study prompt,
 * Mark done, the concept revision and its cards all work as they did, on the same records.
 * Marking a lesson done changes that item only; it never records a coding attempt.
 */
export default async function Lesson({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  // Practice off (WI-154): decided before any loader, so nothing is read or sent.
  const gate = await areaGate('practice');
  if (gate.off) return gate.off;
  const { id } = await params;
  const { user, lesson, roadmap } = await load(gate.user, id);
  const today = dayKey(new Date(), user.timezone);
  const { links, ai, cards } = await weekPageReads(user, roadmap);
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
  const home = topic ? `/dsa?phase=${phase}#p-${topic.id}` : '/dsa';
  const rows: Row[] = items.map((item) => ({
    item,
    revision: revisionState(item, today),
    revisionLabel: item.nextRevisionAt ? dateLabel(item.nextRevisionAt) : null,
    doneLabel: item.completedAt
      ? shortDate(dayKey(item.completedAt, user.timezone))
      : null,
    revisionText:
      item.status === 'DONE' && item.nextRevisionAt
        ? revisionContext(revisionDay(item.nextRevisionAt), today)
        : null,
    links: {
      learningTopic: item.learningTopic
        ? {
            id: item.learningTopic.id,
            title: item.learningTopic.title,
            subject: item.learningTopic.subject.name,
          }
        : null,
      dsaProblem: null,
      dsaTopic: item.dsaTopic,
    },
    cards: cards.filter((c) => c.roadmapItemId === item.id),
    grillable: !!grill && !isTestNamed(item.title, roadmap.title),
    listenable:
      !!grill &&
      !isTestNamed(item.title, roadmap.title) &&
      sourcePlan(item.references).fetch.length > 0,
    shown: true,
  }));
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
          { key: 'c', label: 'Copy the study prompt', press: 'row-copy' },
          { key: 'Escape', label: 'Close the open lesson', press: 'row-close' },
        ]}
      />
      <header className={ROADMAP_HEAD} data-ui="today-head roadmap-head">
        <div className={ui(TODAY_HEAD_ROW, 'look:phone:flex-wrap')}>
          <div className={ui(TODAY_TITLE, 'look:phone:mr-0')}>
            <Link
              prefetch={false}
              {...linkProps(
                'look:inline-flex look:items-center look:gap-1 look:text-[14px]',
              )}
              href={home}
            >
              <ArrowLeft size={14} aria-hidden="true" /> Practice
            </Link>
          </div>
          <div className={ui(TODAY_HEAD_ACTIONS, 'look:phone:contents')}>
            <PanelButton
              panel="lesson-schedule"
              {...buttonProps({ variant: 'secondary', size: 'small' })}
            >
              Schedule
            </PanelButton>
            {current && current.status !== 'DONE' && (
              <AddToWeek target={`lesson:${lesson.id}`} title={current.title} />
            )}
            {current && current.status !== 'DONE' && (
              <StartTarget
                target={`lesson:${lesson.id}`}
                title={current.title}
                variant="secondary"
              />
            )}
          </div>
        </div>
        <div className={WEEK_HEAD}>
          <h1>{topic ? patternLabel(topic.name) : 'Lesson'}</h1>
          <p className={WEEK_HEAD_FACTS} data-ui="week-head-facts">
            <b>
              Learn · {done} done · {items.length - done} left
            </b>
          </p>
        </div>
      </header>
      <SidePanel
        id="lesson-schedule"
        title={`Schedule ${current?.title ?? 'this lesson'}`}
        variant="modal"
      >
        <ScheduleTargetForm
          target={`lesson:${lesson.id}`}
          title={current?.title ?? 'Lesson'}
          day={today}
        />
      </SidePanel>
      <PendingRegion className={WEEK_REGION}>
        <LinkOptionsProvider links={links}>
          <WeekItems
            key={lesson.id}
            roadmap={{
              id: roadmap.id,
              title: roadmap.title,
              promptTemplate: roadmap.promptTemplate,
            }}
            scenarios={scenarios}
            sections={[...roadmap.sections.keys()]}
            rows={rows}
            next={lesson.id}
            section=""
            grill={grill}
          />
        </LinkOptionsProvider>
      </PendingRegion>
    </>
  );
}
