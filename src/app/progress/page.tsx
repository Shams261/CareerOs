import Link from 'next/link';
import { ArrowRight, Flame } from 'lucide-react';
import { owner } from '@/server/db';
import { plural } from '@/lib/copy';
import { cn } from '@/lib/utils';
import { BAR_TITLE, PAGE_TITLE } from '@/components/bar-title';
import { linkProps } from '@/components/ui/button-class';
import { STATEMENT } from '@/components/ui/classes';
import { MAX_POINTS, POINT_EVERY } from '@/features/streak/domain';
import { WeekDots } from '@/features/streak/dots';
import { StreakBreak } from '@/features/streak/break-card';
import { progressPage } from '@/features/progress/page-data';
import {
  ChooseGoalsLine,
  CloseWeekCard,
  FIGURES,
  PANEL,
  POSTER_PANEL,
  WeekClosedLine,
} from '@/features/progress/close-card';
import {
  EarlierWeeks,
  FunnelSection,
  ProgressSection,
  TicketBook,
} from '@/features/progress/sections';

import { SprintSoFarSection, SprintsSection } from '@/features/sprint/sections';
import { WeekSummit } from '@/components/landscape';
import { Disclosure } from '@/components/disclosure';
export const metadata = { title: 'Progress' };

/**
 * Progress (WI-150, ADR-035; redrawn in WI-157, ADR-039). First, when the week can be closed,
 * the Close the week card and its one primary action (or, after it, one line). Then one card
 * for this week: the streak and its dots, "4 of 6 goals · 5 of 7 days counted", the time
 * recorded and the way to Goal; the run that ended, in the same card as Home's; earlier weeks
 * with the bests; since WI-171 this sprint so far as bubbles, in the season's place. Every
 * number is counted from the records.
 */
export default async function Progress({
  searchParams,
}: {
  searchParams: Promise<{ sprint?: string }>;
}) {
  // WI-169: arrived from Delete sprint.
  const sprintDeleted = (await searchParams).sprint === 'deleted';
  const user = await owner();
  const now = new Date();
  const v = await progressPage(user, now);
  const { s } = v;
  return (
    // Room under the last card for Rumi's round button on a phone (X).
    <div className="pb-6 phone:pb-24">
      <header className={BAR_TITLE}>
        <h1 className={PAGE_TITLE}>Progress</h1>
      </header>
      {v.close?.kind === 'close' && v.card && (
        <CloseWeekCard close={v.close} card={v.card} today={v.today} />
      )}
      {v.close?.kind === 'closed' && <WeekClosedLine close={v.close} />}
      {v.close?.kind === 'choose' && <ChooseGoalsLine close={v.close} />}

      {/* One card for this week (O, V): the streak, the week's one number and the time. */}
      {/* The page's one poster card when no week is being closed (WI-170 review). */}
      <section
        className={cn(
          v.close?.kind === 'close' ? PANEL : POSTER_PANEL,
          'relative',
        )}
        aria-label="This week"
      >
        {/* WI-170: the week as a summit in the card's corner; its flag turns gold when every
            goal is done. */}
        <WeekSummit
          className="absolute top-4 right-5 h-11 w-16 phone:hidden"
          reached={
            v.number.goals.total > 0 &&
            v.number.goals.done === v.number.goals.total
          }
        />
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 pr-20 phone:pr-0">
          <h2
            // The card's one statement on the scale (WI-168, UX-4): Inter 24, 20 on a phone.
            className={cn('m-0 flex items-center gap-2', STATEMENT, FIGURES)}
          >
            <Flame
              size={24}
              aria-hidden="true"
              className={s.todayCounts ? 'text-primary' : 'text-meta'}
            />
            {v.headline}
          </h2>
          <WeekDots week={s.week} />
        </div>
        {v.dots && <p className="m-0 mt-2 text-row-2 text-ink-2">{v.dots}</p>}
        <p className="m-0 mt-3 text-body text-ink tabular-nums">
          <b>This week</b> · {v.number.line}
        </p>
        <p className="m-0 mt-1 flex flex-wrap items-center gap-x-2 text-ink-2 tabular-nums">
          <span>{v.recorded}</span>
          <span aria-hidden="true" className="phone:hidden">
            ·
          </span>
          <Link
            {...linkProps('inline-flex min-h-11 items-center gap-1')}
            href="/calendar"
            prefetch={false}
          >
            {v.number.goals.total ? 'Open Goal' : 'Choose this week’s goals'}
            <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </p>
        {/* The streak's rules and its history are one link away (WI-170 review). */}
        <Disclosure variant="link" label="Streak details" className="mt-1">
          <p className="m-0 mt-1 text-row-2 text-ink-2">
            {v.openLine} {plural(s.points, 'point')} of {MAX_POINTS} saved; one
            more for every {POINT_EVERY} days that count.
          </p>
          {v.runs && (
            <p className="m-0 mt-2 text-row-2 text-meta tabular-nums">
              {v.runs}
            </p>
          )}
        </Disclosure>
      </section>

      {/* The run that ended yesterday, the same card as Home's (S). */}
      {/* Progress keeps the way back all day, after "Let it go" on Home too (WI-184). */}
      <StreakBreak
        s={s}
        said={v.brokeSaid}
        always
        practice={v.practice}
        className="mb-4"
      />

      {/* WI-171: the stretch since the last Start fresh as live bubbles (the season's line was
          here; Look back is in this card). */}
      <ProgressSection name="This sprint so far">
        <SprintSoFarSection user={user} now={now} />
      </ProgressSection>
      {/* WI-179: the Big 3 tickets of the last eight weeks. */}
      <ProgressSection name="Ticket book">
        <TicketBook user={user} now={now} />
      </ProgressSection>
      <ProgressSection name="Earlier weeks">
        <EarlierWeeks user={user} now={now} />
      </ProgressSection>
      <ProgressSection name="Sprints">
        <SprintsSection user={user} deleted={sprintDeleted} />
      </ProgressSection>
      {user.jobsOn && (
        <ProgressSection name="Job search">
          <FunnelSection user={user} now={now} />
        </ProgressSection>
      )}
    </div>
  );
}
