import { randomUUID } from 'node:crypto';
import Link from 'next/link';
import { Check } from 'lucide-react';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { clockTime, weekdayDate } from '@/lib/time';
import { progressWords } from '@/features/week/domain';
import type { WeekGoalView } from '@/features/week/page-data';
import { weekGoalAction } from '@/features/week/actions';
import { FinishGoal, MoveGoal, ScheduleGoal, StartGoal } from './goal-controls';
import { buttonProps, linkProps } from '@/components/ui/button-class';
import { ROW_META, ROW_TITLE } from '@/components/ui/classes';

/** Where a goal stands on the days of its week, in a few words. */
function goalWhen(g: WeekGoalView, today: string, zone: string) {
  const open = g.occurrences.filter((o) =>
    ['PLANNED', 'IN_PROGRESS'].includes(o.status),
  );
  const next = open.find((o) => o.day >= today) ?? null;
  if (next)
    return `${next.day === today ? 'Today' : weekdayDate(next.day)} ${clockTime(next.start, zone)}`;
  if (g.day) return g.day === today ? 'Today' : weekdayDate(g.day);
  return null;
}
/** The goal is on today's list: an occurrence today, or it waits on today. */
const onToday = (g: WeekGoalView, today: string) =>
  g.day === today ||
  g.occurrences.some(
    (o) => o.day === today && ['PLANNED', 'IN_PROGRESS'].includes(o.status),
  );

/**
 * This week's goals as a list (WI-152): each goal once, however many days it is scheduled on,
 * with what is recorded on it and the same actions everywhere. On Home a goal that is already
 * on today's list says so instead of offering a second Start.
 */
export function WeekGoalList({
  goals,
  today,
  zone,
  mode,
  days = [],
}: {
  goals: WeekGoalView[];
  today: string;
  zone: string;
  /** `home`: Start once, no editing. `goal`: every action. `past`: a week that ended, read only. */
  mode: 'home' | 'goal' | 'past';
  /** Today to the week's Sunday, for "Add to a day". */
  days?: { day: string; label: string }[];
}) {
  const tomorrow = days[1]?.day ?? today;
  if (!goals.length) return null;
  return (
    <ol className="m-0 flex list-none flex-col p-0">
      {goals.map((g) => {
        const when = goalWhen(g, today, zone);
        const scheduled = onToday(g, today);
        const facts = [
          g.source === 'Your own' ? null : g.source,
          g.progress ? progressWords(g.progress, g.unit) : null,
          g.done ? null : when,
          g.carried ? 'carried' : null,
          mode === 'past' && !g.done && g.settledAt ? 'not finished' : null,
        ].filter(Boolean);
        return (
          <li
            key={g.id}
            className="grid grid-cols-[1.25rem_minmax(0,1fr)] items-start gap-x-3 gap-y-2 border-t border-divider py-3 first:border-t-0"
          >
            <span
              aria-hidden="true"
              className={cn(
                'mt-1 grid size-[1.15rem] place-items-center rounded-full border-[1.6px]',
                g.done
                  ? 'border-success bg-success text-surface'
                  : 'border-border',
              )}
            >
              {g.done && <Check size={12} strokeWidth={3} />}
            </span>
            <div className="min-w-0">
              <p
                className={cn(
                  'm-0 [overflow-wrap:anywhere]',
                  ROW_TITLE,
                  g.done && 'font-medium text-meta',
                )}
              >
                {g.href ? (
                  <Link {...linkProps()} href={g.href} prefetch={false}>
                    {g.title}
                  </Link>
                ) : (
                  g.title
                )}
                {g.done && <span className="sr-only"> (done)</span>}
              </p>
              <p className={cn('m-0', ROW_META)}>{facts.join(' · ')}</p>
              {!g.done && mode !== 'past' && (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {mode === 'home' && scheduled ? (
                    <span className="text-small font-medium text-primary">
                      Scheduled today
                    </span>
                  ) : (
                    <StartGoal goalId={g.id} title={g.title} small />
                  )}
                  {mode === 'goal' && (
                    <>
                      {g.kind === 'own' ? (
                        <FinishGoal
                          goalId={g.id}
                          title={g.title}
                          requestId={randomUUID()}
                          left={g.progress?.left}
                          unit={g.unit}
                          small
                          broadcast="week"
                        />
                      ) : (
                        g.href && (
                          <Link
                            {...buttonProps({
                              variant: 'secondary',
                              size: 'small',
                            })}
                            href={g.href}
                            prefetch={false}
                          >
                            {g.kind === 'problem'
                              ? 'Record an attempt'
                              : 'Open'}
                          </Link>
                        )
                      )}
                      <ScheduleGoal
                        goalId={g.id}
                        title={g.title}
                        days={days}
                        defaultDay={today}
                      />
                      {days.length > 1 && scheduled && (
                        <MoveGoal
                          goalId={g.id}
                          title={g.title}
                          tomorrow={tomorrow}
                          small
                          broadcast="week"
                        />
                      )}
                      {!g.progress?.done && (
                        <ActionForm
                          action={weekGoalAction}
                          label={`Remove ${g.title}`}
                          broadcast="week"
                        >
                          <input type="hidden" name="id" value={g.id} />
                          <Button
                            variant="link"
                            name="op"
                            value="remove"
                            aria-label={`Remove: ${g.title}`}
                          >
                            Remove
                          </Button>
                        </ActionForm>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
