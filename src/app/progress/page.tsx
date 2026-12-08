import Link from 'next/link';
import { ArrowRight, Flame } from 'lucide-react';
import { owner } from '@/server/db';
import { plural } from '@/lib/copy';
import { cn } from '@/lib/utils';
import { BAR_TITLE } from '@/components/bar-title';
import { linkProps } from '@/components/ui/button-class';
import { MAX_POINTS, POINT_EVERY } from '@/features/streak/domain';
import { WeekDots } from '@/features/streak/dots';
import { StreakBreak } from '@/features/streak/break-card';
import { progressPage } from '@/features/progress/page-data';
import {
  ChooseGoalsLine,
  CloseWeekCard,
  FIGURES,
  PANEL,
  WeekClosedLine,
} from '@/features/progress/close-card';
import {
  EarlierWeeks,
  FunnelSection,
  ProgressSection,
  SeasonSection,
} from '@/features/progress/sections';

export const metadata = { title: 'Progress' };

/**
 * Progress (WI-150, ADR-035; redrawn in WI-157, ADR-039). First, when the week can be closed,
 * the Close the week card and its one primary action (or, after it, one line). Then one card
 * for this week: the streak and its dots, "4 of 6 goals · 5 of 7 days counted", the time
 * recorded and the way to Goal; the run that ended, in the same card as Home's; earlier weeks
 * with the bests; the season in one line. Every number is counted from the records.
 */
export default async function Progress() {
  const user = await owner();
  const now = new Date();
  const v = await progressPage(user, now);
  const { s } = v;
  return (
    // Room under the last card for Rumi's round button on a phone (X).
    <div className="pb-6 phone:pb-24">
      <header className={BAR_TITLE}>
        <h1 className="m-0 font-display text-[32px] leading-none font-semibold tracking-[-0.01em] phone:text-[28px]">
          Progress
        </h1>
      </header>
      {v.close?.kind === 'close' && v.card && (
        <CloseWeekCard close={v.close} card={v.card} today={v.today} />
      )}
      {v.close?.kind === 'closed' && <WeekClosedLine close={v.close} />}
      {v.close?.kind === 'choose' && <ChooseGoalsLine close={v.close} />}

      {/* One card for this week (O, V): the streak, the week's one number and the time. */}
      <section className={PANEL} aria-label="This week">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <h2
            className={cn(
              'm-0 flex items-center gap-2 font-display text-[1.9rem] leading-none font-semibold phone:text-[1.6rem]',
              FIGURES,
            )}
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
        {v.dots && (
          <p className="m-0 mt-2 text-[0.92rem] text-ink-2">{v.dots}</p>
        )}
        <p className="m-0 mt-3 text-[1.05rem] text-ink tabular-nums">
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
        <p className="m-0 mt-1 text-[0.92rem] text-ink-2">
          {v.openLine} {plural(s.points, 'point')} of {MAX_POINTS} saved; one
          more for every {POINT_EVERY} days that count.
        </p>
        {v.runs && (
          <p className="m-0 mt-2 text-[0.92rem] text-meta tabular-nums">
            {v.runs}
          </p>
        )}
      </section>

      {/* The run that ended yesterday, the same card as Home's (S). */}
      <StreakBreak s={s} said={v.brokeSaid} className="mb-4" />

      <ProgressSection name="Earlier weeks">
        <EarlierWeeks user={user} now={now} />
      </ProgressSection>
      <ProgressSection name="Your season">
        <SeasonSection user={user} now={now} />
      </ProgressSection>
      {user.jobsOn && (
        <ProgressSection name="Job search">
          <FunnelSection user={user} now={now} />
        </ProgressSection>
      )}
    </div>
  );
}
