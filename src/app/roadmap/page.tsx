import Link from 'next/link';
import { ArrowRight, Search } from 'lucide-react';
import { owner } from '@/server/db';
import { dayKey, shortDate } from '@/lib/time';
import { inPractice, itemHref, shownTitle, weekHref } from '@/lib/item-href';
import { addressId, withoutNul } from '@/lib/validation';
import { BAR_TITLE, PAGE_TITLE } from '@/components/bar-title';
import { Disclosure } from '@/components/disclosure';
import { PageShortcuts } from '@/components/shortcuts';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { FeedbackOutlet } from '@/components/feedback-outlet';
import { Tally } from '@/components/tally';
import { PanelButton, SidePanel } from '@/components/side-panel';
import { buttonProps, linkProps } from '@/components/ui/button-class';
import { StudyBanner, StudyLink } from '@/features/dsa/study-banner';
import { StartTarget } from '@/features/quicklog/start-button';
import { runningSession } from '@/features/execution/page-data';
import { RoadmapForm } from '@/features/roadmap/forms';
import { RoadmapSections } from '@/features/roadmap/sections';
import { DueList } from '@/features/roadmap/due-list';
import {
  partMarks,
  revisionDue,
  roadmapActivity,
  roadmapList,
} from '@/features/roadmap/service';
import { findItems } from '@/features/roadmap/rows';
import { grillState } from '@/features/roadmap/page-data';
import { targets } from '@/features/goals/service';
import {
  currentStudy,
  partKey,
  revisionDay,
  revisionQueue,
} from '@/features/roadmap/domain';
import {
  partLabel,
  partName,
  startLength,
} from '@/features/roadmap/week-items-domain';
import { readyRoadmaps } from '@/features/curriculum/service';
import { addReadyRoadmapAction } from '@/features/curriculum/actions';
export const metadata = { title: 'Roadmap' };

/**
 * The Roadmap page (WI-088, redrawn in WI-159): the title in the header's band with Add a
 * roadmap; the Current study banner (the roadmap in use, its part and next item with Start);
 * Find an item over every roadmap; the roadmaps as sections that open to their parts, one at a
 * time; what is due in a panel with Quiz me; and the ready roadmaps the workspace can add.
 */
export default async function RoadmapPage({
  searchParams,
}: {
  /** `?open=<id>`: the roadmap open; `?q=`: Find an item. */
  searchParams: Promise<{ open?: string; q?: string }>;
}) {
  const user = await owner(),
    now = new Date(),
    today = dayKey(now, user.timezone),
    { open: openAsked, q: asked } = await searchParams;
  // WI-166: a NUL byte in Find reached PostgreSQL (the error page); an `?open=` that cannot be an
  // id opens the roadmap in use. A repeated parameter (an array) counts as not given.
  const open = addressId(openAsked);
  const q = withoutNul(typeof asked === 'string' ? asked : '')
    .trim()
    .slice(0, 80);
  const [
    { goals },
    every,
    allDue,
    activity,
    ready,
    running,
    grill,
    found,
    marks,
  ] = await Promise.all([
    targets(user, now),
    roadmapList(user, now),
    revisionDue(user, now),
    roadmapActivity(user, now),
    readyRoadmaps(user),
    runningSession(user),
    grillState(user, true),
    q ? findItems(user, q) : Promise.resolve([]),
    partMarks(user),
  ]);
  // WI-147: a roadmap presented in Practice is not listed here, and its revisions are due
  // there. Every other roadmap, the owner's own and the archived ones are untouched.
  const roadmaps = every.filter((r) => r.surface !== 'PRACTICE');
  const live = roadmaps.filter((r) => !r.archivedAt),
    archived = roadmaps.filter((r) => r.archivedAt);
  const due = allDue.filter((i) => !inPractice(i));
  const study = currentStudy(live, activity, marks);
  const sections = live.map((r) => {
    const dueBySection = new Map<string, number>();
    for (const item of revisionQueue(
      r.items.map((i) => ({ ...i, roadmap: r })),
      today,
    ))
      dueBySection.set(item.section, (dueBySection.get(item.section) ?? 0) + 1);
    return {
      id: r.id,
      title: r.title,
      done: r.progress.done,
      total: r.progress.total,
      due: r.due,
      // One part is in study (WI-184): the banner's, on its roadmap only.
      current: study?.roadmapId === r.id ? study.part : null,
      nextTitle:
        study?.roadmapId === r.id ? shownTitle(study.next.title) : null,
      parts: r.sections.map((s, i) => ({
        name: partName(s.name),
        section: s.name,
        marked: marks.marked.has(partKey(r.id, s.name)),
        label: partLabel(i),
        total: s.total,
        done: s.done,
        due: dueBySection.get(s.name) ?? 0,
        href: weekHref(r.id, s.name),
      })),
    };
  });
  // The parts' names by roadmap, for the Due list's "Backend › Part 02".
  const partOf = new Map(
    roadmaps.map((r) => [r.id, r.sections.map((s) => s.name)]),
  );
  const dueRows = due.map((i) => {
    const at = partOf.get(i.roadmap.id)?.indexOf(i.section) ?? -1;
    const since = i.nextRevisionAt ? revisionDay(i.nextRevisionAt) : today;
    return {
      id: i.id,
      title: shownTitle(i.title),
      href: itemHref({ ...i, roadmapId: i.roadmap.id }, 'revision'),
      context: `${i.roadmap.title} › ${at >= 0 ? partLabel(at) : partName(i.section)} · ${since >= today ? 'Due today' : `Due since ${shortDate(since)}`}`,
      quiz: i.roadmap.studyAi
        ? {
            id: i.id,
            title: i.title,
            scope: i.scope,
            checkpoint: i.checkpoint,
            references: i.references,
          }
        : null,
    };
  });
  const studyRoadmap = study && live.find((r) => r.id === study.roadmapId);
  const nextEstimate = studyRoadmap?.items.find(
    (i) => i.id === study?.next.id,
  )?.estimateMinutes;
  const openId =
    open && live.some((r) => r.id === open)
      ? open
      : (study?.roadmapId ?? live[0]?.id ?? null);
  const goalOptions = goals.map((g) => ({ id: g.id, title: g.title }));
  return (
    <>
      <PageShortcuts
        shortcuts={[{ key: 'n', label: 'Add a roadmap', press: 'new-roadmap' }]}
      />
      <header className={BAR_TITLE}>
        <h1 className={PAGE_TITLE}>Roadmap</h1>
        <PanelButton
          panel="new-roadmap"
          data-shortcut="new-roadmap"
          {...buttonProps({ variant: 'secondary', size: 'small' })}
        >
          Add a roadmap
        </PanelButton>
      </header>
      <SidePanel id="new-roadmap" title="Add a roadmap" variant="modal">
        <RoadmapForm goals={goalOptions} />
      </SidePanel>
      <div className="max-w-[1040px] min-[1600px]:mx-auto min-[1600px]:max-w-[1180px]">
        <FeedbackOutlet channel="roadmaps" className="mb-2" />
        {study && (
          <StudyBanner
            eyebrow="Current study"
            line={
              <>
                <span className="font-medium text-ink-2">{study.roadmap}</span>{' '}
                <span aria-hidden="true" className="text-meta">
                  ›
                </span>
                <span className="sr-only">,</span> {partLabel(study.partIndex)}{' '}
                · {partName(study.part)}
                {/* The count never splits over two lines (WI-167, UX-13), and never starts one
                    with its dot (WI-174): a no-break space ties it to the name's last word. */}
                {'\u00a0'}
                <span className="text-[15px] font-normal tracking-normal whitespace-nowrap text-ink-2">
                  · <Tally done={study.done} total={study.total} />
                </span>
              </>
            }
            next={
              <>
                <span className="text-meta">Next: </span>
                <StudyLink href={study.href}>
                  {shownTitle(study.next.title)}
                </StudyLink>
              </>
            }
            action={
              <div className="flex flex-wrap items-center gap-2">
                {!running && (
                  <StartTarget
                    target={`lesson:${study.next.id}`}
                    title={shownTitle(study.next.title)}
                    minutes={startLength(nextEstimate)}
                  />
                )}
                <Link
                  prefetch={false}
                  {...buttonProps({ variant: 'secondary' })}
                  href={study.href}
                >
                  Open
                </Link>
              </div>
            }
          />
        )}
        {(dueRows.length > 0 || live.length > 0) && (
          // WI-170 (the owner's review): the search is one full line over the roadmaps, at the
          // left; the revisions due sit under it, in that order for the eye and for Tab.
          <div className="mt-3 mb-4 flex flex-col items-stretch gap-2">
            {live.length > 0 && (
              <form
                role="search"
                action="/roadmap"
                className="flex w-full items-center gap-2"
              >
                <label className="m-0 flex-1">
                  <span className="sr-only">Find an item</span>
                  <input
                    type="search"
                    name="q"
                    defaultValue={q}
                    maxLength={80}
                    placeholder="Find an item"
                    className="m-0 h-10 w-full text-[14px]"
                  />
                </label>
                <Button variant="secondary" size="small" aria-label="Find">
                  <Search size={15} aria-hidden="true" />
                </Button>
              </form>
            )}
            {dueRows.length > 0 ? (
              <PanelButton
                panel="due"
                {...buttonProps(
                  { variant: 'link' },
                  'self-start text-small font-semibold',
                )}
                data-ui="roadmap-due"
              >
                {dueRows.length} due for revision{' '}
                <ArrowRight size={14} aria-hidden="true" />
              </PanelButton>
            ) : null}
          </div>
        )}
        {q && (
          <section
            aria-label="Items found"
            className="mb-5 rounded-xl border border-border bg-surface px-4 py-2 [box-shadow:var(--shadow-sm)]"
          >
            <p className="m-0 flex flex-wrap items-center justify-between gap-2 py-1.5 text-[13px] text-ink-2">
              {found.length
                ? `${found.length === 40 ? '40 or more' : found.length} found for “${q}”`
                : `Nothing matches “${q}” in your roadmaps.`}
              <Link prefetch={false} {...linkProps()} href="/roadmap">
                Clear
              </Link>
            </p>
            <ul className="m-0 list-none p-0">
              {found.map((i) => {
                const at = partOf.get(i.roadmapId)?.indexOf(i.section) ?? -1;
                return (
                  <li key={i.id} className="border-t border-t-divider py-2.5">
                    <Link
                      prefetch={false}
                      className="font-semibold text-ink no-underline [overflow-wrap:anywhere] hover:underline"
                      href={itemHref({ ...i, roadmap: null })}
                    >
                      {shownTitle(i.title)}
                    </Link>
                    <span className="block text-[13px] text-ink-2">
                      {i.roadmap.title} ›{' '}
                      {at >= 0 ? partLabel(at) : partName(i.section)}
                      {i.status === 'DONE' ? ' · Done' : ''}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
        {live.length > 0 && (
          <RoadmapSections roadmaps={sections} openId={openId} />
        )}
        {ready.some((r) => !r.dsa) &&
          (live.length ? (
            <Disclosure
              variant="link"
              label="Add a ready roadmap"
              className="mt-6"
            >
              <ReadyList ready={ready.filter((r) => !r.dsa)} />
            </Disclosure>
          ) : (
            <section aria-labelledby="ready-heading" className="mt-2">
              <h2
                id="ready-heading"
                className="m-0 mb-1 font-display text-[22px] font-semibold"
              >
                Add a ready roadmap
              </h2>
              <p className="m-0 mb-3 text-[15px] text-ink-2">
                Or make your own with Add a roadmap.
              </p>
              <ReadyList ready={ready.filter((r) => !r.dsa)} />
            </section>
          ))}
        {!live.length && !ready.some((r) => !r.dsa) && (
          <section className="mt-2 grid max-w-(--reading-max) justify-items-start gap-3">
            <h2 className="m-0 font-display text-[22px] font-semibold">
              Your first roadmap
            </h2>
            <p className="m-0 text-[15px] text-ink-2">
              The topics you want to be ready for, in parts, with what you have
              covered.
            </p>
            <PanelButton panel="new-roadmap" {...buttonProps({})}>
              Add a roadmap
            </PanelButton>
          </section>
        )}
        {archived.length > 0 && (
          <Disclosure
            variant="link"
            label={`Archived · ${archived.length}`}
            className="mt-4"
          >
            {archived.map((r) => (
              <p key={r.id}>
                <Link
                  prefetch={false}
                  {...linkProps()}
                  href={`/roadmap/${r.id}`}
                >
                  {r.title}
                </Link>
              </p>
            ))}
          </Disclosure>
        )}
        <SidePanel id="due" title={`Due for revision · ${dueRows.length}`}>
          <DueList rows={dueRows} budget={grill?.budget ?? null} />
        </SidePanel>
      </div>
    </>
  );
}

/** The published roadmaps not in the workspace yet, each with Add (WI-159, decision 5). */
function ReadyList({
  ready,
}: {
  ready: { title: string; description: string | null; items: number }[];
}) {
  return (
    <ul
      className="m-0 list-none overflow-hidden rounded-xl border border-border bg-surface p-0 [box-shadow:var(--shadow-sm)]"
      aria-label="Ready roadmaps"
    >
      {ready.map((r) => (
        <li
          key={r.title}
          data-ready-roadmap
          className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 border-t border-t-divider px-4 py-3 first:border-t-0"
        >
          <span className="min-w-0">
            <b className="block text-[16px] font-semibold [overflow-wrap:anywhere]">
              {r.title}
            </b>
            <span className="block text-[13.5px] text-ink-2 [overflow-wrap:anywhere]">
              {r.description ? `${oneLine(r.description)} · ` : ''}
              {r.items} item{r.items === 1 ? '' : 's'}
            </span>
          </span>
          <ActionForm
            action={addReadyRoadmapAction}
            label={`Add ${r.title}`}
            broadcast="roadmaps"
            toast
          >
            <input type="hidden" name="title" value={r.title} />
            <Button
              variant="secondary"
              size="small"
              aria-label={`Add ${r.title}`}
            >
              Add
            </Button>
          </ActionForm>
        </li>
      ))}
    </ul>
  );
}

/** A description's first sentence, so each ready roadmap is one line. */
const oneLine = (text: string) => {
  const first = text.split(/(?<=[.!?])\s/)[0] ?? text;
  return first.length > 140 ? `${first.slice(0, 137)}…` : first;
};
