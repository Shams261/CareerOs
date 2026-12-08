import Link from 'next/link';
import { RumiPose } from '@/features/agent/pose';
import { areaGate } from '@/features/areas/gate';
import { dayKey } from '@/lib/time';
import { jobSnapshot } from '@/features/jobs/service';
import { isOpen, splitMoves } from '@/features/jobs/domain';
import { ClosedRow, MoveRow } from '@/features/jobs/components';
import { QuickAddForm } from '@/features/jobs/forms';
import { JobSearch } from '@/features/jobs/search';
import { LIST_HEADING } from '@/features/jobs/classes';
import { PanelButton, SidePanel } from '@/components/side-panel';
import { FeedbackOutlet } from '@/components/feedback-outlet';
import { BAR_TITLE } from '@/components/bar-title';
import { plural } from '@/lib/copy';
import { buttonProps, linkProps } from '@/components/ui/button-class';
import { EMPTY, EYEBROW, SETUP_CARD } from '@/components/ui/classes';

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
  const interviews = open
    .flatMap((a) => a.rounds)
    .filter((r) => r.status === 'SCHEDULED' && r.scheduledStart >= now).length;
  const offers = open.filter((a) => a.stage === 'OFFER').length;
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
        <h1 className="m-0 font-display text-[32px] leading-none font-semibold tracking-[-0.01em] phone:text-[28px]">
          Jobs
        </h1>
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
            <ul className="m-0 grid list-none gap-2.5 p-0">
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
          <p className="mx-0 mt-0 mb-4 text-[15px] text-ink-2">
            {facts.join(' · ')}
          </p>
          {open.length > SEARCH_FROM && <JobSearch />}
          <FeedbackOutlet channel="applications" className="mb-3" />
          <section aria-labelledby="mine-heading" className="mb-7">
            <h2 id="mine-heading" className={LIST_HEADING}>
              Your move
            </h2>
            {mine.length ? (
              <ul className="m-0 grid list-none gap-2.5 p-0">
                {mine.map(({ app, move }) => (
                  <MoveRow
                    key={app.id}
                    app={app}
                    move={move}
                    now={now}
                    zone={zone}
                  />
                ))}
              </ul>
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
              <ul className="m-0 grid list-none gap-2.5 p-0">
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
