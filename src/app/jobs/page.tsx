import Link from 'next/link';
import { RumiPose } from '@/features/agent/pose';
import { areaGate } from '@/features/areas/gate';
import { dayKey, hhmm } from '@/lib/time';
import { cn } from '@/lib/utils';
import { jobSnapshot } from '@/features/jobs/service';
import {
  firstMoves,
  isOpen,
  roundDay,
  splitMoves,
} from '@/features/jobs/domain';
import { ClosedRow, JOB_LIST, MoveRow } from '@/features/jobs/components';
import { QuickAddForm } from '@/features/jobs/forms';
import { JobSearch } from '@/features/jobs/search';
import { LIST_HEADING } from '@/features/jobs/classes';
import { PanelButton, SidePanel } from '@/components/side-panel';
import { FeedbackOutlet } from '@/components/feedback-outlet';
import { BAR_TITLE, PAGE_TITLE } from '@/components/bar-title';
import { plural, TODAY_FIRST } from '@/lib/copy';
import { MoreRows } from '@/features/jobs/more-rows';
import { buttonProps, linkProps } from '@/components/ui/button-class';
import {
  EMPTY,
  EYEBROW,
  LABEL,
  SETUP_CARD,
  STATEMENT,
} from '@/components/ui/classes';

export const metadata = { title: 'Jobs' };

/** A long list gets the search (WI-161: one live field, no Filter button). */
const SEARCH_FROM = 8;

/**
 * Jobs (WI-022; redrawn in WI-161, the owner's decision 1 of 2026-12-07): one "Your move" list,
 * everything the owner acts on soonest first with the offer in it, then "Waiting on them", and
 * the closed applications one link away. One facts line; the funnel is on Progress.
 */
export default async function Jobs({
  searchParams,
}: {
  searchParams: Promise<{ view?: string }>;
}) {
  // Jobs off (WI-154): decided before any loader, so nothing is read or sent.
  const gate = await areaGate('jobs');
  if (gate.off) return gate.off;
  const user = gate.user,
    now = new Date(),
    zone = user.timezone,
    today = dayKey(now, zone),
    { view } = await searchParams,
    // The older links (?view=rejected, ?view=withdrawn) open the closed list too.
    closedView = ['closed', 'rejected', 'withdrawn'].includes(view ?? '');
  // A closed application's row is read only for the list that shows it (WI-160, ARCH-7).
  const data = await jobSnapshot(user, now, closedView);
  const open = data.apps.filter((a) => isOpen(a.stage));
  const total = open.length + data.closed;
  const { mine, theirs } = splitMoves(open, now, zone);
  // Today's three first (WI-174, the owner's choice); an application touched in the last hour
  // (just added, just moved) stays in view, so what was just done never disappears.
  const { first, later } = firstMoves(mine, now);
  const interviews = open
    .flatMap((a) => a.rounds)
    .filter((r) => r.status === 'SCHEDULED' && r.scheduledStart >= now).length;
  const offers = open.filter((a) => a.stage === 'OFFER').length;
  // WI-170: the next interview on the page's one poster card.
  const nextUp = open
    .flatMap((a) => a.rounds.map((r) => ({ company: a.company, round: r })))
    .filter(
      (x) => x.round.status === 'SCHEDULED' && x.round.scheduledStart >= now,
    )
    .sort((a, b) => +a.round.scheduledStart - +b.round.scheduledStart)[0];
  const facts = [
    `${open.length} active`,
    interviews ? `${plural(interviews, 'interview')} ahead` : null,
    offers ? plural(offers, 'offer') : null,
  ].filter(Boolean);
  const closed = data.apps
    .filter((a) => !isOpen(a.stage))
    .filter(
      (a) =>
        view === 'closed' || !closedView || a.stage === view!.toUpperCase(),
    )
    .sort((a, b) => +b.lastActivityAt - +a.lastActivityAt);
  return (
    <div className="pb-6 phone:pb-24">
      <header className={BAR_TITLE}>
        <h1 className={PAGE_TITLE}>Jobs</h1>
        {total > 0 && (
          <PanelButton
            panel="add-application"
            {...buttonProps({ variant: 'secondary', size: 'small' })}
          >
            Add application
          </PanelButton>
        )}
      </header>
      {total > 0 && (
        <SidePanel id="add-application" title="Add application" variant="modal">
          <QuickAddForm today={today} inPanel />
        </SidePanel>
      )}
      {!total ? (
        <section className={SETUP_CARD} aria-labelledby="setup-heading">
          <RumiPose pose="heading-out" size={104} className="mb-3.5 block" />
          <p className={EYEBROW}>Start here</p>
          <h2 id="setup-heading">Track your first application.</h2>
          <p>
            Company and role are enough. Interviews and next steps come later.
          </p>
          <QuickAddForm today={today} />
        </section>
      ) : closedView ? (
        <section aria-labelledby="closed-heading">
          <p className="mx-0 mt-0 mb-4">
            <Link {...linkProps()} href="/jobs" prefetch={false}>
              Open applications
            </Link>
          </p>
          <h2 id="closed-heading" className={LIST_HEADING}>
            Closed
          </h2>
          {data.closed > SEARCH_FROM && <JobSearch />}
          {closed.length ? (
            <ul className={JOB_LIST}>
              {closed.map((a) => (
                <ClosedRow key={a.id} app={a} zone={zone} />
              ))}
            </ul>
          ) : (
            <p className={EMPTY}>No closed applications.</p>
          )}
        </section>
      ) : (
        <>
          {/* The page's one poster card (WI-170, the owner's review): how many moves are
              yours and theirs, and the next interview. */}
          <section
            aria-label="Where your search stands"
            className="mb-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-lg border-2 border-outline bg-surface px-6 py-4 [box-shadow:var(--shadow-poster-sm)] phone:px-4"
          >
            <div className="min-w-0">
              <p className={cn('m-0', STATEMENT)}>
                {/* Today's three first (WI-174, the owner's choice): "10 moves" read as debt. */}
                {later.length
                  ? `${plural(first.length, 'move')} for you · ${later.length} more`
                  : mine.length
                    ? `${plural(mine.length, 'move')} for you`
                    : 'Nothing for you to do'}
                {theirs.length > 0 && (
                  <span className="font-normal text-ink-2">
                    {' '}
                    · {theirs.length} waiting on them
                  </span>
                )}
              </p>
              <p className="m-0 mt-1 text-row-2 text-ink-2">
                {facts.join(' · ')}
              </p>
            </div>
            {nextUp && (
              <div className="min-w-0 text-right phone:text-left">
                {/* "Next round" (WI-174): a take-home is a round, not an interview. */}
                <p className={cn('m-0', LABEL)}>Next round</p>
                <p className="m-0 text-row font-semibold text-ink [overflow-wrap:anywhere]">
                  {nextUp.company} · {nextUp.round.title}
                </p>
                <p className="m-0 text-row-2 text-ink-2 tabular-nums">
                  {roundDay(nextUp.round.scheduledStart, now, zone)},{' '}
                  {hhmm(nextUp.round.scheduledStart, zone)}
                </p>
              </div>
            )}
          </section>
          {open.length > SEARCH_FROM && <JobSearch closed={data.closedNames} />}
          <FeedbackOutlet channel="applications" className="mb-3" />
          <section aria-labelledby="mine-heading" className="mb-7">
            <h2 id="mine-heading" className={LIST_HEADING}>
              Your move
            </h2>
            {mine.length ? (
              <>
                <ul className={JOB_LIST}>
                  {first.map(({ app, move }) => (
                    <MoveRow
                      key={app.id}
                      app={app}
                      move={move}
                      now={now}
                      zone={zone}
                    />
                  ))}
                </ul>
                {later.length > 0 && (
                  <MoreRows count={later.length}>
                    <ul className={cn(JOB_LIST, 'mt-2')}>
                      {later.map(({ app, move }) => (
                        <MoveRow
                          key={app.id}
                          app={app}
                          move={move}
                          now={now}
                          zone={zone}
                        />
                      ))}
                    </ul>
                  </MoreRows>
                )}
              </>
            ) : (
              <p className={EMPTY}>
                Nothing for you to do. Every move is theirs.
              </p>
            )}
          </section>
          {theirs.length > 0 && (
            <section aria-labelledby="theirs-heading" className="mb-7">
              <h2 id="theirs-heading" className={LIST_HEADING}>
                Waiting on them
              </h2>
              <ul className={JOB_LIST}>
                {theirs.map(({ app, move }) => (
                  <MoveRow
                    key={app.id}
                    app={app}
                    move={move}
                    now={now}
                    zone={zone}
                  />
                ))}
              </ul>
            </section>
          )}
          {data.closed > 0 && (
            <p className="m-0">
              <Link {...linkProps()} href="/jobs?view=closed" prefetch={false}>
                Closed · {data.closed}
              </Link>
            </p>
          )}
        </>
      )}
    </div>
  );
}
