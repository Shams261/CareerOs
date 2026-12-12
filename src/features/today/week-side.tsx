import Link from 'next/link';
import { ArrowRight, ChevronRight } from 'lucide-react';
import { plural } from '@/lib/copy';
import { cn } from '@/lib/utils';
import { targetLabel } from '@/features/roadmap/domain';
import { WeekGoalList } from '@/features/quicklog/goal-list';
import { PanelButton, SidePanel } from './panels';
import type { TodayView } from './page-data';
import { buttonProps, linkProps } from '@/components/ui/button-class';
import { TODAY_RAIL } from '@/components/ui/classes';

const LABEL =
  'm-0 text-[0.75rem] font-bold tracking-[0.1em] text-meta uppercase';
const TILE_PHONE =
  'phone:rounded-lg phone:border phone:border-border phone:bg-surface-2 phone:p-3';
const TILE_SIDE = `flex flex-col gap-1.5 border-b border-divider py-5 first:pt-0 last:border-b-0 phone:first:pt-3 phone:last:border-b ${TILE_PHONE}`;
/** Under the day, three across: no rules between them. */
const TILE_ROW = `flex flex-col gap-1.5 ${TILE_PHONE}`;

/**
 * Beside the day (Home, 2026-12-04): three quiet facts, each one press from its place. This
 * week's goals as a count with one mark per goal, the Target with the days left, and Notes.
 * No cards and no lists here: the week's list opens as a panel (and from "Choose from this
 * week"), where a goal already on today's list says "Scheduled today". On a phone they are
 * small tiles under the day.
 */
export function WeekSide({ v }: { v: TodayView }) {
  const { week, weekNow, today, user, nearestGoal, notes } = v;
  const listed = week.filter((g) => g.listed);
  const target = nearestGoal?.targetDate?.toISOString().slice(0, 10) ?? null;
  // With no goals for the week the day takes the whole width and these go under it
  // (the owner, 2026-12-05); once the week has goals they stand beside the day.
  // One number on every page (WI-166, the final audit's T2-5): the week's listed goals, as on
  // Goal, Progress, Rumi and the reminders (`weekFact`); a goal for one day only is today's.
  const all = {
    total: listed.length,
    done: listed.filter((g) => g.done).length,
  };
  const under = !all.total;
  const TILE = under ? TILE_ROW : TILE_SIDE;
  return (
    <>
      <aside
        className={cn(
          TODAY_RAIL,
          'flex flex-col phone:mt-4 phone:mb-16 phone:grid phone:grid-cols-2 phone:gap-2',
          under &&
            'mt-6 min-[701px]:grid min-[701px]:grid-cols-3 min-[701px]:gap-x-10',
        )}
        aria-label="This week, your target and notes"
      >
        <section className={TILE} aria-label="This week’s goals">
          <p className={LABEL}>This week</p>
          {weekNow && all.total ? (
            <>
              <PanelButton
                panel="week-goals"
                {...buttonProps(
                  { variant: 'link' },
                  'text-left text-[1.15rem] font-semibold text-ink no-underline',
                )}
              >
                {all.done} of {plural(all.total, 'goal')}
              </PanelButton>
              <span className="flex gap-1" aria-hidden="true">
                {[...listed]
                  .sort((a, b) => Number(b.done) - Number(a.done))
                  .map((g) => (
                    <i
                      key={g.id}
                      className={`h-1 flex-1 rounded-pill ${g.done ? 'bg-primary' : 'bg-border'}`}
                    />
                  ))}
              </span>
              <span className="text-[0.85rem] text-meta">
                {all.total > all.done && weekNow.daysLeft > 0
                  ? `${plural(weekNow.daysLeft, 'day')} left`
                  : all.total > all.done
                    ? 'The week ends today'
                    : 'All done'}
              </span>
            </>
          ) : (
            <span className="text-[0.92rem] text-ink-2">None chosen yet</span>
          )}
          <Link
            {...linkProps(
              'inline-flex items-center gap-1 text-[0.9rem] font-semibold',
            )}
            href="/calendar"
            prefetch={false}
          >
            {all.total ? 'Open Goal' : 'Choose this week’s goals'}
            <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </section>
        <section className={TILE} aria-label="Your target">
          <p className={LABEL}>Target</p>
          <PanelButton
            panel="goal"
            {...buttonProps(
              { variant: 'link' },
              'text-left text-[1.15rem] font-semibold text-ink no-underline [overflow-wrap:anywhere]',
            )}
          >
            {nearestGoal ? nearestGoal.title : 'Set a target'}
          </PanelButton>
          {nearestGoal && target && (
            <span className="text-[0.85rem] text-meta">
              {targetLabel(target, today)}
            </span>
          )}
        </section>
        <section className={`${TILE} phone:col-span-2`} aria-label="Notes">
          <p className={LABEL}>Notes</p>
          <PanelButton
            panel="notes"
            {...buttonProps(
              { variant: 'link' },
              'inline-flex items-center gap-1 text-left text-[0.95rem] font-semibold',
            )}
          >
            {notes.length ? plural(notes.length, 'note') : 'Write a note'}
            <ChevronRight size={14} aria-hidden="true" />
          </PanelButton>
        </section>
      </aside>
      <SidePanel id="week-goals" title="This week’s goals">
        {listed.length ? (
          <WeekGoalList
            goals={listed}
            today={today}
            zone={user.timezone}
            mode="home"
          />
        ) : (
          <p className="m-0 text-ink-2">
            None chosen yet. A short list for the week keeps each day small.
          </p>
        )}
        <p className="m-0 mt-2">
          <Link {...linkProps()} href="/calendar" prefetch={false}>
            {listed.length ? 'Open Goal' : 'Choose this week’s goals'}{' '}
            <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </p>
      </SidePanel>
    </>
  );
}
