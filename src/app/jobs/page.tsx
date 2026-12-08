import { RumiPose } from '@/features/agent/pose';
import Link from 'next/link';
import { groupLabel } from '@/features/schedule/block-row';
import { areaGate } from '@/features/areas/gate';
import { dayKey, hhmm, shortDate, weekdayDate } from '@/lib/time';
import { funnelSnapshot, jobSnapshot } from '@/features/jobs/service';
import { FUNNEL_STEPS } from '@/features/jobs/funnel';
import { weekOf } from '@/lib/day';
import { shiftDay } from '@/lib/day';
import {
  applicationMove,
  filterApplications,
  funnelRows,
  inProcessStages,
  isOpen,
  isWaiting,
  label,
  needsAction,
  nextRound,
  pipelineStages,
  upcomingInterviews,
  views,
} from '@/features/jobs/domain';
import { aiPolicyLabel } from '@/features/jobs/formats';
import { ApplicationRow } from '@/features/jobs/components';
import { QuickAddForm } from '@/features/jobs/forms';
import { PanelButton, SidePanel } from '@/components/side-panel';
import { UtilityMenu } from '@/components/utility-menu';
import { FeedbackOutlet } from '@/components/feedback-outlet';
import { Button } from '@/components/ui/button';
import { plural } from '@/lib/copy';
import { cn } from '@/lib/utils';
import { RAIL_HEAD, RAIL_HEADING } from '@/features/jobs/classes';
import { buttonProps, linkProps } from '@/components/ui/button-class';
import {
  ACTIONS,
  CARD,
  DSA_FILTERS,
  EMPTY,
  EYEBROW,
  MUTED,
  PAGE_HEAD_ACTIONS_PRACTICE,
  PAGE_HEAD_PRACTICE,
  PLAIN_LIST,
  PRACTICE_FACTS,
  RAIL_EMPTY,
  RAIL_ITEM,
  RAIL_MAIN,
  SECTION_HEAD,
  SETUP_CARD,
  TODAY_RAIL,
  TODAY_UTIL,
  TODAY_WORKSPACE_RAIL,
  ui,
} from '@/components/ui/classes';
import { PAGE_HEAD_BUTTONS } from '@/components/ui/classes';

// The list beside the rail; below 1100px one column, the list first and the rail after it.
const WORKSPACE_PLACES =
  "grid-cols-[minmax(0,1fr)_340px] grid-rows-none [grid-template-areas:'main_rail'] max-[1100px]:grid-cols-[minmax(0,1fr)] max-[1100px]:[grid-template-areas:'main'_'rail']";
// A view as a pill: teal words, grey when pointed at; the one that is open stays grey in ink.
const VIEW =
  'inline-flex min-h-8 items-center rounded-[999px] px-3 py-1 font-semibold no-underline phone:min-h-11';
// The funnel's cells: numbers at the right on one line, a hairline under each row; a phone
// tightens them.
const CELL =
  'px-2.5 py-2 text-right whitespace-nowrap phone:px-1 phone:py-[7px]';
const CELL_LINE = 'border-b border-b-divider';
// A row's own header reads as words, not as a column label.
const ROW_HEAD =
  'px-2.5 py-2 text-left text-[14px] tracking-normal whitespace-nowrap text-ink normal-case phone:px-1 phone:py-[7px] phone:text-[13px]';
// A column's label: small, in the secondary ink; the first one starts the row at the left.
const COLUMN_HEAD = `${CELL_LINE} px-2.5 py-2 text-[12px] font-semibold whitespace-nowrap text-ink-2 phone:px-1 phone:py-[7px] phone:text-[10px] phone:tracking-[0.02em]`;
export const metadata = { title: 'Jobs' };

const FILTER_THRESHOLD = 8;
const RAIL_INTERVIEWS = 5;
export default async function Jobs({
  searchParams,
}: {
  searchParams: Promise<{
    view?: string;
    q?: string;
    focus?: string;
    source?: string;
    funnel?: string;
  }>;
}) {
  // Jobs off (WI-154): decided before any loader, so nothing is read or sent.
  const gate = await areaGate('jobs');
  if (gate.off) return gate.off;
  const user = gate.user,
    now = new Date(),
    zone = user.timezone,
    today = dayKey(now, zone),
    filter = await searchParams,
    view = views.includes(filter.view as (typeof views)[number])
      ? filter.view
      : 'active',
    // A closed application's row is read only for a view that shows it (WI-160, ARCH-7).
    withClosed = !['active', 'offer'].includes(view!),
    [data, funnel] = await Promise.all([
      jobSnapshot(user, now, withClosed),
      funnelSnapshot(user, now),
    ]);
  const apps = data.apps;
  const total = withClosed ? apps.length : apps.length + data.closed;
  const upcoming = apps.filter((a) => nextRound(a.rounds, now)).length;
  const filtering =
    total > FILTER_THRESHOLD || !!(filter.q || filter.focus || filter.source);
  const visible = filterApplications(apps, filter, now, zone);
  // The rail carries what the list does not (WI-096): the next interviews with their prep.
  const interviews = upcomingInterviews(apps, now, RAIL_INTERVIEWS);
  const whenLabel = (d: Date) => {
    const day = dayKey(d, zone);
    return `${day === today ? 'Today' : day === shiftDay(today, 1) ? 'Tomorrow' : weekdayDate(day)} · ${hhmm(d, zone)}`;
  };
  const funnelView = funnelRows(
    funnel.weeks,
    weekOf(today),
    filter.funnel === 'all',
  );
  const grouped = view === 'active' || view === 'all';
  const sources = [
    ...new Set(apps.map((a) => a.source).filter(Boolean)),
  ].sort();
  const counts = {
    active: apps.filter((a) => inProcessStages.includes(a.stage)).length,
    offers: apps.filter((a) => a.stage === 'OFFER').length,
    closed: data.closed,
    waiting: apps.filter(isWaiting).length,
    action: apps.filter(needsAction).length,
  };
  const summary = [
    `${counts.active} active`,
    upcoming ? plural(upcoming, 'upcoming interview') : null,
    counts.offers ? plural(counts.offers, 'offer') : null,
    counts.action ? `${counts.action} your move` : null,
    counts.waiting
      ? `${counts.waiting} waiting on ${counts.waiting === 1 ? 'a company' : 'companies'}`
      : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const w = data.weekly;
  const weekFacts = (
    [
      [w.submitted, 'application', 'applications'],
      [w.recruiterScreens, 'recruiter screen', 'recruiter screens'],
      [w.technical, 'technical interview', 'technical interviews'],
      [w.interviewsCompleted, 'interview completed', 'interviews completed'],
      [w.followUpsDue, 'follow-up due', 'follow-ups due'],
      [w.followUpsDone, 'follow-up done', 'follow-ups done'],
      [w.stageMoves, 'stage move', 'stage moves'],
      [w.offers, 'offer', 'offers'],
      [w.rejections, 'rejection', 'rejections'],
    ] as const
  )
    .filter(([n]) => n > 0)
    .map(([n, one, many]) => `${n} ${n === 1 ? one : many}`);
  // Sort inside a stage by the move's due instant, then company.
  const byMove = (a: (typeof apps)[number], b: (typeof apps)[number]) =>
    applicationMove(a, now, zone).due - applicationMove(b, now, zone).due ||
    a.company.localeCompare(b.company);
  const groups = grouped
    ? [...pipelineStages, 'REJECTED' as const, 'WITHDRAWN' as const]
        .map((stage) => ({
          stage,
          items: visible.filter((a) => a.stage === stage).sort(byMove),
        }))
        .filter((g) => g.items.length)
    : [{ stage: null, items: [...visible].sort(byMove) }];
  return (
    <>
      {/* The head like Practice (WI-096): the title and the facts left, More and Add
          application at the right; on a phone the title and More share a row and Add
          application sits under them. */}
      <div
        className={ui(PAGE_HEAD_PRACTICE, PAGE_HEAD_BUTTONS)}
        data-ui="page-head practice-head"
      >
        <h1>Jobs</h1>
        {total > 0 && (
          <div className={PAGE_HEAD_ACTIONS_PRACTICE}>
            <UtilityMenu>
              <Link
                {...buttonProps(
                  { variant: 'link', hook: 'today-util' },
                  TODAY_UTIL,
                )}
                href="/settings#notifications-heading"
                prefetch={false}
              >
                Reminder settings
              </Link>
            </UtilityMenu>
            <PanelButton
              panel="add-application"
              {...buttonProps(
                {},
                'phone:col-[1/-1] phone:w-full phone:justify-center phone:text-left phone:whitespace-normal',
              )}
            >
              Add application
            </PanelButton>
          </div>
        )}
      </div>
      {total > 0 && (
        <>
          <p className={ui(PRACTICE_FACTS, 'm-0')} data-ui="practice-facts">
            {summary.split(' · ').map((part) => (
              <span key={part}>{part}</span>
            ))}
          </p>
          <p
            className={ui(PRACTICE_FACTS, 'mx-0 mt-1.5 mb-0')}
            data-ui="practice-facts"
          >
            <span>This week</span>
            {weekFacts.length ? (
              weekFacts.map((f) => <span key={f}>{f}</span>)
            ) : (
              <span>nothing recorded yet</span>
            )}
          </p>
          <SidePanel
            id="add-application"
            title="Add application"
            variant="modal"
          >
            <QuickAddForm today={today} inPanel />
          </SidePanel>
        </>
      )}
      {!total ? (
        <section className={SETUP_CARD} aria-labelledby="setup-heading">
          <RumiPose pose="heading-out" size={104} className="mb-3.5 block" />
          <p className={EYEBROW}>Start here</p>
          <h2 id="setup-heading">Track your first application.</h2>
          <p>
            Company and role are enough. Stages, interviews and next actions
            come later.
          </p>
          <QuickAddForm today={today} />
        </section>
      ) : (
        <div className={ui(TODAY_WORKSPACE_RAIL, WORKSPACE_PLACES)}>
          <section className={RAIL_MAIN} aria-labelledby="pipeline-heading">
            <div className={SECTION_HEAD} data-ui="section-head">
              <h2 id="pipeline-heading">Applications</h2>
            </div>
            <FeedbackOutlet channel="applications" className="mb-2" />
            <nav
              className="mb-3 flex flex-wrap gap-x-2 gap-y-1"
              aria-label="Show"
            >
              {(
                [
                  ['active', 'Active', counts.active],
                  ['offer', 'Offers', counts.offers],
                  ['closed', 'Closed', counts.closed],
                  ['all', 'All', total],
                ] as const
              )
                .filter(([v, , n]) => n > 0 || view === v)
                .map(([v, text, n]) => (
                  <Link
                    key={v}
                    className={cn(
                      VIEW,
                      view === v
                        ? 'bg-subtle text-ink'
                        : 'text-primary hover:bg-subtle',
                    )}
                    href={v === 'active' ? '/jobs' : `/jobs?view=${v}`}
                    aria-current={view === v ? 'page' : undefined}
                    prefetch={false}
                  >
                    {text} · {n}
                  </Link>
                ))}
            </nav>
            {filtering && (
              <form className={ui(DSA_FILTERS, 'mb-4')}>
                {view !== 'active' && (
                  <input type="hidden" name="view" value={view} />
                )}
                <label>
                  Search
                  <input
                    name="q"
                    defaultValue={filter.q ?? ''}
                    placeholder="Company or role"
                  />
                </label>
                <label>
                  Focus
                  <select name="focus" defaultValue={filter.focus ?? ''}>
                    <option value="">Everything</option>
                    <option value="attention">Needs attention</option>
                    <option value="action">Your move</option>
                    <option value="waiting">Waiting on company</option>
                    <option value="interview">Upcoming interview</option>
                  </select>
                </label>
                {sources.length > 0 && (
                  <label>
                    Source
                    <select name="source" defaultValue={filter.source ?? ''}>
                      <option value="">Any source</option>
                      {sources.map((s) => (
                        <option key={s} value={s!}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <div className={ACTIONS} data-ui="actions">
                  <Button variant="secondary">Filter</Button>
                  <Link {...linkProps()} href="/jobs" prefetch={false}>
                    Clear
                  </Link>
                </div>
              </form>
            )}
            {groups.map((g) => (
              <div key={g.stage ?? 'all'} className="mt-[18px]">
                {g.stage && (
                  <p data-part="label" className={groupLabel()}>
                    {label(g.stage)} · {g.items.length}
                  </p>
                )}
                <ul className={ui(PLAIN_LIST, 'm-0')}>
                  {g.items.map((a) => (
                    <ApplicationRow
                      key={a.id}
                      app={a}
                      now={now}
                      zone={zone}
                      showStage={!g.stage}
                    />
                  ))}
                </ul>
              </div>
            ))}
            {!visible.length && (
              <p className={EMPTY}>
                {view === 'active'
                  ? 'No active applications.'
                  : view === 'closed'
                    ? 'No closed applications.'
                    : 'No applications match this view.'}
              </p>
            )}
            {/* The funnel (WI-056): once a few applications are out, by the week they went. */}
            {funnel.sent >= 3 && (
              <section className="mt-7" aria-labelledby="funnel-heading">
                <div className={SECTION_HEAD} data-ui="section-head">
                  <h2 id="funnel-heading">Funnel</h2>
                  {funnelView.folded > 0 && (
                    <Link
                      {...linkProps()}
                      href="/jobs?funnel=all"
                      prefetch={false}
                    >
                      Show all {funnel.weeks.length} weeks
                    </Link>
                  )}
                  {filter.funnel === 'all' && (
                    <Link {...linkProps()} href="/jobs" prefetch={false}>
                      Fold the empty weeks
                    </Link>
                  )}
                </div>
                <div
                  className="overflow-x-auto"
                  role="region"
                  aria-label="Funnel table"
                  tabIndex={0}
                >
                  <table className="w-full border-collapse text-[14px] tabular-nums phone:text-[13px]">
                    <caption className="sr-only">
                      Applications by the week they were sent, and how far each
                      got
                    </caption>
                    <thead>
                      <tr>
                        <th scope="col" className={`${COLUMN_HEAD} text-left`}>
                          Week
                        </th>
                        {FUNNEL_STEPS.map((step) => (
                          <th
                            scope="col"
                            key={step}
                            className={`${COLUMN_HEAD} text-right`}
                          >
                            {step}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {funnelView.rows.map((w) => (
                        <tr key={w.monday}>
                          <th
                            scope="row"
                            className={`${ROW_HEAD} ${CELL_LINE} font-medium`}
                          >
                            {w.monday === weekOf(today)
                              ? 'This week'
                              : shortDate(w.monday)}
                          </th>
                          {w.counts.map((n, i) => (
                            <td
                              key={FUNNEL_STEPS[i]}
                              className={ui(n ? '' : MUTED, CELL, CELL_LINE)}
                            >
                              {n}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr>
                        <th
                          scope="row"
                          className={`${ROW_HEAD} [border-bottom:0] font-semibold`}
                        >
                          All time
                        </th>
                        {funnel.all.map((n, i) => (
                          <td
                            key={FUNNEL_STEPS[i]}
                            className={`${CELL} [border-bottom:0] font-semibold`}
                          >
                            {n}
                          </td>
                        ))}
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </section>
            )}
          </section>
          <aside className={TODAY_RAIL}>
            <section className={CARD} aria-labelledby="next-interviews-heading">
              {/* Rumi sits in the heading's row, never over the list (WI-160, UX-13): at
                  Larger text and on a phone the corner pose covered tomorrow's interview. */}
              <div className="mb-1 flex items-center justify-between gap-3">
                <h2 id="next-interviews-heading" className={RAIL_HEADING}>
                  Interviews next
                </h2>
                <RumiPose
                  pose="interview-ready"
                  size={48}
                  className="shrink-0"
                />
              </div>
              {!interviews.length && (
                <p className={RAIL_EMPTY}>No interview scheduled yet.</p>
              )}
              {interviews.length > 0 && (
                <ul className={ui(PLAIN_LIST, 'look:m-0')}>
                  {interviews.map((r) => (
                    <li key={r.id} className={RAIL_ITEM}>
                      <Link
                        className="group grid gap-0.5 px-0 py-2 text-[14px] text-inherit no-underline"
                        href={`/jobs/${r.applicationId}#round-${r.id}`}
                        prefetch={false}
                      >
                        <b className="font-semibold group-hover:text-primary">
                          {r.company} · {r.title}
                        </b>
                        <span className={ui(MUTED, 'text-[13px]')}>
                          {whenLabel(r.scheduledStart)}
                          {r.openPrep
                            ? ` · ${r.openPrep} prep item${r.openPrep === 1 ? '' : 's'} open`
                            : ''}
                          {r.aiPolicy !== 'UNKNOWN'
                            ? ` · ${aiPolicyLabel[r.aiPolicy as keyof typeof aiPolicyLabel]}`
                            : ''}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            {data.block && (
              <section className={CARD} aria-labelledby="block-heading">
                <div className={RAIL_HEAD}>
                  <h2 id="block-heading" className={RAIL_HEADING}>
                    Next job search goal
                  </h2>
                </div>
                <p className="mx-0 mt-1 mb-0 text-[14px]">
                  <strong className="block">{data.block.title}</strong>
                  <span className={MUTED}>
                    {dayKey(data.block.plannedStart, zone) === today
                      ? 'Today'
                      : weekdayDate(dayKey(data.block.plannedStart, zone))}{' '}
                    · {hhmm(data.block.plannedStart, zone)}–
                    {hhmm(data.block.plannedEnd, zone)}
                  </span>
                </p>
              </section>
            )}
          </aside>
        </div>
      )}
    </>
  );
}
