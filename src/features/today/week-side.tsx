import { Suspense } from 'react';
import Link from 'next/link';
import { SetupRail } from '@/features/setup/rail';
import { NudgesOffCard } from '@/features/nudges/off-card';
import { ArrowRight } from 'lucide-react';
import { SidePanel } from './panels';
import { weekLine } from '@/features/week/domain';
import { WeekGoalList } from '@/features/quicklog/goal-list';
import type { TodayView } from './page-data';

/**
 * This week's goals beside today (WI-152): the week's short list, each goal once. A goal
 * already on today's list says "Scheduled today"; the others start from here, so every goal's
 * Start is on Home exactly once. The same list opens as a panel from "Choose from this week".
 */
export function WeekSide({ v }: { v: TodayView }) {
  const { week, weekNow, today, user } = v;
  const listed = week.filter((g) => g.listed);
  const list = (
    <WeekGoalList
      goals={listed}
      today={today}
      zone={user.timezone}
      mode="home"
    />
  );
  const more = (
    <p className="m-0 mt-2">
      <Link className="link" href="/calendar" prefetch={false}>
        {listed.length ? 'Open Goal' : 'Choose this week’s goals'}{' '}
        <ArrowRight size={14} aria-hidden="true" />
      </Link>
    </p>
  );
  return (
    <>
      <aside className="today-rail" aria-labelledby="week-side-heading">
        <section className="card rail-card">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <h2 id="week-side-heading" className="m-0">
              This week’s goals
            </h2>
            {weekNow && weekLine(weekNow) && (
              <span className="text-[0.85rem] text-meta">
                {weekLine(weekNow)}
              </span>
            )}
          </div>
          {listed.length ? (
            list
          ) : (
            <p className="m-0 mt-2 text-[0.92rem] text-ink-2">
              None chosen yet. A short list for the week keeps each day small.
            </p>
          )}
          {more}
        </section>
        {/* As before WI-152: the setup steps while several are left, and the nudges card
            only while every study nudge is off. Onboarding is not part of this change. */}
        <Suspense fallback={null}>
          <SetupRail user={user} />
        </Suspense>
        <Suspense fallback={null}>
          <NudgesOffCard user={user} />
        </Suspense>
      </aside>
      <SidePanel id="week-goals" title="This week’s goals">
        {list}
        {more}
      </SidePanel>
    </>
  );
}
