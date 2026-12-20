import { ConfirmDelete } from '@/components/confirm-delete';
import { deleteRoadmapAction } from '@/features/deletes/actions';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { owner } from '@/server/db';
import { PanelButton, SidePanel } from '@/components/side-panel';
import { Suspense } from 'react';
import { QuietBoundary } from '@/components/quiet-boundary';
import { ActionForm } from '@/components/action-form';
import { MoreMenu } from '@/components/more-menu';
import { BAR_TITLE } from '@/components/bar-title';
import { BulkItemsForm, RoadmapForm } from '@/features/roadmap/forms';
import { ItemList } from '@/features/roadmap/item-list';
import { PartMenu } from '@/features/roadmap/part-menu';
import { GrillState, WeekShortcuts } from '@/features/roadmap/grill';
import {
  initialItem,
  neighbourSections,
  nextSectionWithMatch,
  partLabel,
  partName,
  shownRows,
  weekSection,
} from '@/features/roadmap/week-items-domain';
import { ItemFilters } from '@/features/roadmap/filters';
import { PendingRegion } from '@/components/pending-region';
import { roadmapRevisionAction } from '@/features/roadmap/actions';
import {
  partMarks,
  roadmapHead,
  roadmapSection,
  roadmapSummary,
} from '@/features/roadmap/service';
import { revisionState, studyPart } from '@/features/roadmap/domain';
import {
  DEFAULT_SCENARIOS,
  promptChoices,
  type Scenario,
} from '@/features/roadmap/prompt';
import {
  itemCards,
  itemRows,
  itemSessionEnded,
  itemWeekGoals,
  weekChoices,
} from '@/features/roadmap/rows';
import { runningSession } from '@/features/execution/page-data';
import { dayKey } from '@/lib/time';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { grillState, weekPageReads } from '@/features/roadmap/page-data';
import { DSA_ROADMAP_KEY, shownTitle, weekHref } from '@/lib/item-href';
import type { ScheduleUser } from '@/server/lock';
import { LegacyDsaRedirect } from '@/features/dsa/legacy-redirect';
import { buttonProps, linkProps } from '@/components/ui/button-class';
import { MENU_ITEM, MENU_ITEM_DANGER } from '@/components/ui/classes';
/** The DSA curriculum while it is shown in Practice: its old address leads there (WI-147). */
const inPracticeNow = (r: { key: string | null; surface: string }) =>
  r.key === DSA_ROADMAP_KEY && r.surface === 'PRACTICE';

/** The tab names the part and the roadmap (WI-089), so open parts can be told apart. */
export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ section?: string }>;
}) {
  const [user, { id }, query] = await Promise.all([
    owner(),
    params,
    searchParams,
  ]);
  // The roadmap's own row first (WI-158, ARCH-7): one small statement, no items.
  const roadmap = await roadmapHead(user, id);
  // Not the owner's, or gone: a 404 status, not a 200 with the not-found page (WI-090).
  if (!roadmap) notFound();
  if (inPracticeNow(roadmap)) return { title: roadmap.title };
  // The part the page shows: the one asked for, else the current one (WI-159: a roadmap made
  // a moment ago opens on its first part with no `?section=`).
  const { sections, next } = await roadmapSummary(user, id);
  const shown =
    query.section && sections.has(query.section)
      ? query.section
      : query.section
        ? null
        : (next?.section ?? [...sections.keys()][0] ?? null);
  return {
    title: shown ? `${shown} · ${roadmap.title}` : roadmap.title,
  };
}

/** Grill Me's state, streamed on its own (WI-158, ARCH-6): the part never waits for it. */
async function GrillLoader({
  user,
  studyAi,
}: {
  user: ScheduleUser;
  studyAi: boolean;
}) {
  return <GrillState grill={await grillState(user, studyAi)} />;
}

const shows = ['all', 'open', 'revision', 'asked'] as const;
type Show = (typeof shows)[number];

/**
 * One part of a roadmap as its own page (WI-088, redrawn in WI-159): the breadcrumb
 * "Roadmap › <roadmap>" with "Part 01 of 10 ⌄", the part's name and count, and its items as the
 * rows Practice's lessons use. `?section=` names the part (the current one when absent),
 * `#item-` the open row, `?shown=` how many rows a long part draws, `?block=` the session
 * Focus came back from.
 */
export default async function RoadmapDetail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    section?: string;
    q?: string;
    show?: string;
    shown?: string;
    block?: string;
  }>;
}) {
  const user = await owner(),
    { id } = await params,
    query = await searchParams,
    roadmap = await roadmapHead(user, id);
  if (!roadmap) notFound();
  // WI-147: while the DSA curriculum is presented in Practice, its old address leads there
  // (and an `#item-` bookmark to that item); the rollback switch brings this page back. Decided
  // before any item is read (WI-158, ARCH-7).
  if (inPracticeNow(roadmap)) return <LegacyDsaRedirect />;
  const today = dayKey(new Date(), user.timezone);
  // Every item in a few columns for the parts, counts and filters; the open part's items whole.
  const summary = await roadmapSummary(user, id);
  const sectionNames = [...summary.sections.keys()];
  const scenarios = (roadmap.scenarios as Scenario[] | null)?.length
    ? (roadmap.scenarios as Scenario[])
    : DEFAULT_SCENARIOS;
  const show: Show = shows.includes(query.show as Show)
    ? (query.show as Show)
    : 'all';
  const q = (query.q ?? '').trim().toLowerCase();
  const doneToday = (item: { completedAt: Date | null }) =>
    !!item.completedAt && dayKey(item.completedAt, user.timezone) === today;
  const shown = (item: (typeof summary.items)[number]) =>
    // An item done today stays in the "not done" view until tomorrow (WI-048).
    (show === 'all' ||
      (show === 'open' && (item.status !== 'DONE' || doneToday(item))) ||
      (show === 'revision' &&
        ['due', 'overdue'].includes(
          revisionState({ ...item, roadmap }, today),
        )) ||
      (show === 'asked' && item.askedInInterview)) &&
    (!q || item.title.toLowerCase().includes(q));
  const allRows = sectionNames
    .flatMap((name) => summary.sections.get(name)!)
    .map((item) => ({
      id: item.id,
      section: item.section,
      status: item.status,
      shown: shown(item),
    }));
  const section = weekSection(sectionNames, {
    asked: query.section ?? null,
    filtered: show !== 'all' || !!q,
    rows: allRows,
    // The part in study, as /roadmap's banner has it (WI-184): the owner's Start and marks.
    current: studyPart(
      id,
      [...summary.sections].map(([name, items]) => ({
        name,
        total: items.length,
        done: items.filter((i) => i.status === 'DONE').length,
      })),
      summary.next?.section ?? null,
      await partMarks(user),
    ),
  });
  const partAt = section ? sectionNames.indexOf(section) : -1;
  const [items, running, asking] = await Promise.all([
    section ? roadmapSection(user, id, section) : Promise.resolve([]),
    runningSession(user),
    itemSessionEnded(user, query.block, roadmap.id),
  ]);
  const listed = items.filter((i) => {
    const s = summary.items.find((x) => x.id === i.id);
    return !s || shown(s);
  });
  const sectionDone = items.filter((i) => i.status === 'DONE').length;
  const sectionNext =
    summary.next?.section === section
      ? summary.next
      : (items.find((i) => i.status === 'IN_PROGRESS') ??
        items.find((i) => i.status === 'NOT_STARTED') ??
        null);
  // A long part draws its first rows (WI-159): enough to hold the row that opens.
  const first = initialItem(
    listed.map((i) => ({
      id: i.id,
      section: i.section,
      status: i.status,
      shown: true,
    })),
    { hash: asking, section, next: summary.next?.id ?? null },
  );
  const count = shownRows(
    listed.length,
    query.shown,
    listed.findIndex((i) => i.id === first),
  );
  const page = listed.slice(0, count);
  const ids = page.map((i) => i.id);
  const [{ goals }, week, cards] = await Promise.all([
    weekPageReads(user),
    itemWeekGoals(user, ids),
    itemCards(user, ids),
  ]);
  const rows = itemRows({
    user,
    items: page,
    roadmap,
    today,
    grill: roadmap.studyAi,
    week,
    cards,
  });
  const { prev, next } = neighbourSections(sectionNames, section);
  const matchesElsewhere = allRows.filter(
    (r) => r.shown && r.section !== section,
  ).length;
  const filterQuery = `${show !== 'all' ? `&show=${show}` : ''}${q ? `&q=${encodeURIComponent(query.q ?? '')}` : ''}`;
  const toPart = (name: string) => weekHref(roadmap.id, name);
  // Back to the roadmap list with this roadmap open (WI-158, UX-9).
  const back = `/roadmap?open=${encodeURIComponent(roadmap.id)}`;
  const nextMatch = nextSectionWithMatch(sectionNames, allRows, section);
  const finished =
    summary.progress.total > 0 &&
    summary.progress.done === summary.progress.total;
  const here = section ? `${toPart(section)}${filterQuery}` : back;
  return (
    <>
      <QuietBoundary name="Grill Me">
        <Suspense fallback={null}>
          <GrillLoader user={user} studyAi={roadmap.studyAi} />
        </Suspense>
      </QuietBoundary>
      <WeekShortcuts
        prev={prev ? toPart(prev) : undefined}
        next={next ? toPart(next) : undefined}
        shortcuts={[
          { key: 'n', label: 'Add items', press: 'add-items' },
          { key: 'j', label: 'Next item', press: 'row-next' },
          { key: 'k', label: 'Previous item', press: 'row-prev' },
          { key: 'd', label: 'Mark the open item done', press: 'row-done' },
          { key: 'c', label: 'Copy the study prompt', press: 'row-copy' },
          { key: 'Escape', label: 'Close the open item', press: 'row-close' },
        ]}
      />
      <header className={BAR_TITLE} data-ui="roadmap-head">
        <nav aria-label="Breadcrumb" className="min-w-0">
          <ol className="m-0 flex list-none flex-wrap items-center gap-x-1.5 p-0 text-[15px]">
            <li>
              <Link
                prefetch={false}
                {...linkProps(
                  'inline-flex min-h-11 items-center font-semibold',
                )}
                href="/roadmap"
              >
                Roadmap
              </Link>
            </li>
            <li aria-hidden="true" className="text-meta">
              ›
            </li>
            <li className="min-w-0">
              <Link
                prefetch={false}
                {...linkProps(
                  'inline-flex min-h-11 items-center [overflow-wrap:anywhere]',
                )}
                href={back}
                aria-current={section ? undefined : 'page'}
              >
                {roadmap.title}
                {roadmap.archivedAt ? ' · Archived' : ''}
              </Link>
            </li>
          </ol>
        </nav>
        {/* The part chooser and the roadmap's ⋯ stay together, on their own line on a phone. */}
        <div className="flex items-center gap-2">
          {section && sectionNames.length > 1 && (
            <PartMenu
              label={`${partLabel(partAt)} of ${sectionNames.length}`}
              parts={sectionNames.map((s, i) => ({
                label: partLabel(i),
                name: partName(s),
                href: toPart(s),
                current: s === section,
              }))}
            />
          )}
          <MoreMenu label={`More for ${roadmap.title}`}>
            <PanelButton
              panel="add-items"
              className={MENU_ITEM}
              data-shortcut="add-items"
            >
              Add items
            </PanelButton>
            <PanelButton panel="roadmap-edit" className={MENU_ITEM}>
              Edit roadmap
            </PanelButton>
            <ActionForm
              action={roadmapRevisionAction}
              label={`Revision for ${roadmap.title}`}
              toast
            >
              <input type="hidden" name="id" value={roadmap.id} />
              <input
                type="hidden"
                name="on"
                value={roadmap.revisionOn ? 'false' : 'true'}
              />
              <button
                className={`${MENU_ITEM} whitespace-nowrap`}
                aria-pressed={roadmap.revisionOn}
              >
                {roadmap.revisionOn && (
                  <Check
                    size={14}
                    aria-hidden="true"
                    className="mr-1.5 inline align-[-2px] text-primary"
                  />
                )}
                Revise items after Done
              </button>
            </ActionForm>
            {/* The default curriculum is archived (Edit roadmap → Advanced), never deleted. */}
            {!roadmap.curriculum && (
              <PanelButton panel="roadmap-remove" className={MENU_ITEM_DANGER}>
                Remove roadmap
              </PanelButton>
            )}
          </MoreMenu>
        </div>
      </header>
      <SidePanel id="add-items" title="Add items">
        <BulkItemsForm
          roadmapId={roadmap.id}
          sections={sectionNames}
          section={section ?? undefined}
        />
      </SidePanel>
      <SidePanel id="roadmap-edit" title={`Edit ${roadmap.title}`}>
        <RoadmapForm
          roadmap={roadmap}
          goals={goals.map((g) => ({ id: g.id, title: g.title }))}
        />
      </SidePanel>
      {/* The default curriculum is archived, never deleted (WI-064). */}
      {!roadmap.curriculum && (
        <SidePanel
          id="roadmap-remove"
          title={`Remove ${roadmap.title}`}
          variant="modal"
        >
          <ConfirmDelete
            action={deleteRoadmapAction}
            id={roadmap.id}
            label="Remove roadmap"
            question={`Remove ${roadmap.title} and its ${summary.progress.total} item${summary.progress.total === 1 ? '' : 's'}? Archive (Edit roadmap → Advanced) keeps them; this cannot be undone.`}
          />
        </SidePanel>
      )}
      {!summary.items.length || !section ? (
        // An empty roadmap has one thing to do (WI-159, Y).
        <section className="grid justify-items-start gap-3">
          <h1 className="m-0 font-display text-[28px] leading-tight font-semibold">
            {roadmap.title}
          </h1>
          <p className="m-0 text-[15px] text-ink-2">Nothing here yet.</p>
          <PanelButton panel="add-items" {...buttonProps({})}>
            Add items
          </PanelButton>
        </section>
      ) : (
        <PendingRegion className="grid gap-2 min-[1600px]:mx-auto min-[1600px]:max-w-[1180px] [&.is-pending_[data-ui~=week-items]]:opacity-55 [&.is-pending_[data-ui~=week-items]]:[transition:opacity_var(--motion-fast)_var(--motion-easing)]">
          <div className="mb-2 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
            <div className="min-w-0">
              <h1 className="m-0 font-display text-[28px] leading-tight font-semibold tracking-[-0.01em] [overflow-wrap:anywhere] phone:text-[24px]">
                {partName(section)}
              </h1>
              <p
                className="mt-1 mb-0 text-[15px] text-ink-2"
                data-ui="week-head-facts"
              >
                {finished ? (
                  <b className="font-semibold text-success-text">
                    Finished · All {summary.progress.total} done
                  </b>
                ) : (
                  <b className="font-semibold text-ink">
                    {sectionDone} done · {items.length - sectionDone} left
                  </b>
                )}
                {!finished && sectionNext && (
                  <span> · Next: {shownTitle(sectionNext.title)}</span>
                )}
                {(show !== 'all' || q) && (
                  <span>
                    {' '}
                    · {listed.length} shown
                    {matchesElsewhere > 0 && nextMatch && (
                      <>
                        {', '}
                        <Link
                          prefetch={false}
                          {...linkProps()}
                          href={`${toPart(nextMatch)}${filterQuery}`}
                        >
                          {matchesElsewhere} more in other parts{' '}
                          <ArrowRight size={13} aria-hidden="true" />
                        </Link>
                      </>
                    )}
                  </span>
                )}
              </p>
            </div>
            {items.length > 8 && <ItemFilters q={query.q ?? ''} show={show} />}
          </div>
          <ItemList
            key={`${section}:${q}:${show}:${count}`}
            rows={rows}
            openId={first}
            asking={asking && ids.includes(asking) ? asking : null}
            prompt={{
              roadmap: roadmap.title,
              template: roadmap.promptTemplate,
              ...promptChoices(scenarios),
            }}
            channel="roadmap-items"
            canStart={!running}
            days={weekChoices(today)}
            sections={sectionNames}
            roadmapId={roadmap.id}
            empty={
              q
                ? `Nothing matches “${q}” in this part.`
                : 'Nothing matches here.'
            }
            more={
              count < listed.length
                ? {
                    href: `${here}&shown=${count + 50}`,
                    left: listed.length - count,
                    all: listed.map((i) => i.id),
                    allHref: `${here}&shown=all`,
                  }
                : null
            }
          />
          {/* Room at the foot so the last row clears the floating answer and Rumi's button. */}
          <nav
            className="mt-[22px] flex justify-between gap-4 pb-[72px] text-[14px] font-semibold"
            aria-label="Parts"
          >
            {prev ? (
              <Link
                prefetch={false}
                {...linkProps('inline-flex min-h-11 items-center gap-1')}
                href={toPart(prev)}
              >
                <ArrowLeft size={14} aria-hidden="true" />{' '}
                {partLabel(partAt - 1)}
              </Link>
            ) : (
              <Link
                prefetch={false}
                {...linkProps('inline-flex min-h-11 items-center gap-1')}
                href={back}
              >
                <ArrowLeft size={14} aria-hidden="true" /> {roadmap.title}
              </Link>
            )}
            {next && (
              <Link
                prefetch={false}
                {...linkProps(
                  'ml-auto inline-flex min-h-11 items-center gap-1 text-right',
                )}
                href={toPart(next)}
              >
                {partLabel(partAt + 1)} · {partName(next)}{' '}
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
            )}
          </nav>
        </PendingRegion>
      )}
    </>
  );
}
