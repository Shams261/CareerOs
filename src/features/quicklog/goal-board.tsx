import { randomUUID } from 'node:crypto';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { Check, Star } from 'lucide-react';
import { ActionForm } from '@/components/action-form';
import { MoreMenu } from '@/components/more-menu';
import { TimeField } from '@/components/time-field';
import { BlockRows } from '@/features/schedule/block-row';
import { cn } from '@/lib/utils';
import { clockTime, dayKey, weekdayDate } from '@/lib/time';
import { plural, sentenceStart } from '@/lib/copy';
import { goalChangeRefused, progressWords } from '@/features/week/domain';
import { weekGoalAction } from '@/features/week/actions';
import type { BoardGroup } from '@/features/week/board';
import type { WeekGoalView } from '@/features/week/page-data';
import { FinishGoal, StartGoal } from './goal-controls';
import { moveGoalAction, scheduleGoalAction, startGoalAction } from './actions';
import { buttonProps, linkProps } from '@/components/ui/button-class';
import {
  LABEL,
  MENU_ITEM,
  MENU_ITEM_DANGER,
  ROW_META,
  ROW_TITLE,
} from '@/components/ui/classes';

// A day's group inside the week's card: the scale's label (WI-168, UX-8 keeps capitals here).
const HEAD = cn('m-0 px-5 pt-4 pb-1 phone:px-4', LABEL);
/**
 * A day of the week as its own section (WI-178, the owner's ask of 2026-12-14: "Fri 18 Dec, and
 * its goals under it"): the day's name as a heading on a band, with how many goals it holds.
 */
const DAY_HEAD =
  'm-0 mt-2 flex items-baseline justify-between gap-3 border-y border-divider bg-surface-2 px-5 py-2.5 text-row font-semibold text-ink phone:px-4';

/**
 * The Goal page's one list (2026-12-05): the week's goals grouped by day, each once. A row has
 * Done (or "+1 done") and one menu; Start is only on today's goals. The menu moves a goal to
 * another day or to any day, gives it a time, starts it now, or removes it. A planned row
 * that is no goal's occurrence (a routine, an interview) is drawn by the page.
 */
export function GoalBoard<B>({
  groups,
  today,
  zone,
  openDays,
  over,
  ahead = false,
  bigRoom = false,
  renderBlock,
  renderDay,
}: {
  groups: BoardGroup<WeekGoalView, B>[];
  today: string;
  zone: string;
  /** The days a goal can still go on: today to the week's Sunday, with their labels. */
  openDays: { day: string; label: string }[];
  /** The week is over: its goals are read, not changed. */
  over: boolean;
  /** The week has not begun: units are logged on the day they are done, so none yet. */
  ahead?: boolean;
  /** Fewer than three of the week's Big 3 are chosen (WI-179): a goal can be starred. */
  bigRoom?: boolean;
  renderBlock: (block: B) => ReactNode;
  /** What else a day shows under its goals (WI-161: the day's job steps), or null. */
  renderDay?: (day: string) => ReactNode;
}) {
  const label = (g: BoardGroup<WeekGoalView, B>) =>
    g.kind === 'today'
      ? `Today’s goals · ${weekdayDate(g.day!)}`
      : g.kind === 'day'
        ? weekdayDate(g.day!)
        : g.kind === 'any'
          ? over
            ? 'Not finished'
            : 'Any day'
          : 'Done';
  return (
    <>
      {groups.map((group) => (
        <section key={group.kind + (group.day ?? '')} aria-label={label(group)}>
          {group.day ? (
            <h3
              className={cn(DAY_HEAD, group.kind === 'today' && 'text-primary')}
              id={`day-${group.day}`}
            >
              <span>{label(group)}</span>
              {group.rows.length > 0 && (
                <span className="text-row-2 font-normal text-meta">
                  {plural(group.rows.length, 'goal')}
                </span>
              )}
            </h3>
          ) : (
            <h3 className={HEAD}>{label(group)}</h3>
          )}
          {!group.rows.length && !(group.day && renderDay?.(group.day)) && (
            <p className="m-0 px-5 pb-3 text-row-2 text-meta phone:px-4">
              Nothing for today yet.
            </p>
          )}
          <ol className="m-0 list-none p-0">
            {group.rows.map((row) =>
              row.type === 'block' ? (
                <li
                  key={`b-${(row.block as { id: string }).id}`}
                  className="border-t border-divider px-[17px] first:border-t-0 phone:px-2.5 [&_[data-row]]:list-none"
                >
                  <BlockRows>{renderBlock(row.block)}</BlockRows>
                </li>
              ) : (
                <GoalRow
                  key={row.goal.id}
                  goal={row.goal}
                  at={row.at}
                  timed={!!row.blockId}
                  was={row.was}
                  group={group}
                  today={today}
                  zone={zone}
                  openDays={openDays}
                  over={over}
                  ahead={ahead}
                  bigRoom={bigRoom}
                />
              ),
            )}
          </ol>
          {group.day && renderDay?.(group.day)}
        </section>
      ))}
    </>
  );
}

/** A day in the Move to grid: "Tue 15" ("Today" stays). */
const chipDay = (label: string) => label.split(' ').slice(0, 2).join(' ');
const DAY_CHIP =
  'w-full cursor-pointer rounded-md border border-border bg-surface px-1.5 py-2 text-center text-small font-semibold whitespace-nowrap text-ink hover:border-primary hover:bg-primary-soft';

function GoalRow<B>({
  goal: g,
  at,
  timed,
  was,
  group,
  today,
  zone,
  openDays,
  over,
  ahead,
  bigRoom,
}: {
  goal: WeekGoalView;
  at: Date | null;
  timed: boolean;
  was: string | null;
  group: BoardGroup<WeekGoalView, B>;
  today: string;
  zone: string;
  openDays: { day: string; label: string }[];
  over: boolean;
  ahead: boolean;
  bigRoom: boolean;
}) {
  const facts = [
    at ? clockTime(at, zone) : null,
    g.progress ? progressWords(g.progress, g.unit) : null,
    g.source === 'Your own' ? null : g.source,
    was ? `was for ${weekdayDate(was)}` : null,
    g.carried ? 'carried' : null,
    over && !g.done && g.settledAt ? 'not finished' : null,
    // The day it was done (WI-174): a goal of every day ("Read chapter 3") reads as two
    // separate days in Done, not as one listed twice.
    g.done && g.completedAt
      ? `done ${weekdayDate(dayKey(g.completedAt, zone))}`
      : null,
  ].filter(Boolean);
  const act = !over && !g.done;
  // Started today and not finished: the same press goes back to its session.
  const started = g.occurrences.some(
    (o) => o.status === 'IN_PROGRESS' && o.day === today,
  );
  // A goal with a time moves with its time, to a later day; one without goes to any open day.
  const moveDays = openDays.filter(
    (d) => d.day !== group.day && (!timed || d.day > today),
  );
  return (
    // One row shape in the list (WI-168, UX-14): the title wraps, its actions stay at the right,
    // on a phone too, as the job steps' rows do.
    <li
      data-menu-room
      className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-divider px-5 py-3 first:border-t-0 phone:flex-nowrap phone:px-4"
    >
      {g.done && (
        <span
          aria-hidden="true"
          className="grid size-[1.15rem] flex-none place-items-center rounded-full bg-success text-surface"
        >
          <Check size={12} strokeWidth={3} />
        </span>
      )}
      <div className="min-w-0 flex-1 basis-48 phone:basis-0">
        <p
          className={cn(
            'm-0 [overflow-wrap:anywhere]',
            ROW_TITLE,
            // Done reads as done at a glance: struck through (WI-178, the owner's ask).
            g.done && 'font-medium text-meta line-through decoration-2',
          )}
        >
          {g.big != null && (
            <span role="img" aria-label="One of this week’s Big 3">
              <Star
                size={15}
                aria-hidden="true"
                className="mr-1.5 inline align-[-0.12em] fill-[var(--gold)] text-warning"
              />
            </span>
          )}
          {g.href ? (
            <Link {...linkProps()} href={g.href} prefetch={false}>
              {g.title}
            </Link>
          ) : (
            g.title
          )}
          {g.done && <span className="sr-only"> (done)</span>}
        </p>
        {facts.length > 0 && (
          // A line starts with a capital (WI-174): "Was for Mon 7 Dec", "Done Sat 12 Dec".
          <p className={cn('m-0', ROW_META)}>
            {sentenceStart(facts.join(' · '))}
          </p>
        )}
      </div>
      {act && (
        <div className="flex flex-none items-center gap-2">
          {group.kind === 'today' && (
            <StartGoal
              goalId={g.id}
              title={g.title}
              small
              label={started ? 'Continue' : 'Start'}
            />
          )}
          {/* A week still to come takes no units yet: "+1 done" would only be refused. */}
          {g.kind === 'own' ? (
            ahead && g.progress ? null : (
              <FinishGoal
                goalId={g.id}
                title={g.title}
                requestId={randomUUID()}
                left={g.progress?.left}
                unit={g.unit}
                small
                broadcast="week"
              />
            )
          ) : (
            g.href && (
              <Link
                {...buttonProps({ variant: 'secondary', size: 'small' })}
                href={g.href}
                prefetch={false}
              >
                {g.kind === 'problem' ? 'Record an attempt' : 'Open'}
              </Link>
            )
          )}
          <MoreMenu label={`More for ${g.title}`} room>
            {(moveDays.length > 0 || (!timed && group.day)) && (
              <p className={cn('m-0 px-3 pt-2 pb-1', LABEL)}>Move to</p>
            )}
            {/* The days as small chips, three a line (WI-178, the owner's screenshot of
                2026-12-14: six days one under another made the menu and its row tall). */}
            {moveDays.length > 0 && (
              <div role="none" className="grid grid-cols-3 gap-1 px-2 pb-1">
                {moveDays.map((d) =>
                  timed ? (
                    <ActionForm
                      key={d.day}
                      action={moveGoalAction}
                      broadcast="week"
                    >
                      <input type="hidden" name="goalId" value={g.id} />
                      <input type="hidden" name="day" value={d.day} />
                      <button className={DAY_CHIP}>{chipDay(d.label)}</button>
                    </ActionForm>
                  ) : (
                    <ActionForm
                      key={d.day}
                      action={weekGoalAction}
                      broadcast="week"
                    >
                      <input type="hidden" name="id" value={g.id} />
                      <input type="hidden" name="day" value={d.day} />
                      <button className={DAY_CHIP} name="op" value="day">
                        {chipDay(d.label)}
                      </button>
                    </ActionForm>
                  ),
                )}
              </div>
            )}
            {!timed && group.day && (
              <ActionForm action={weekGoalAction} broadcast="week">
                <input type="hidden" name="id" value={g.id} />
                <button className={MENU_ITEM} name="op" value="anyday">
                  Any day
                </button>
              </ActionForm>
            )}
            {!timed && (
              <ActionForm
                action={scheduleGoalAction}
                broadcast="week"
                label={`Set a time for ${g.title}`}
              >
                <input type="hidden" name="goalId" value={g.id} />
                <input
                  type="hidden"
                  name="day"
                  value={group.day ?? openDays[0]?.day ?? today}
                />
                <input type="hidden" name="allowOverlap" value="on" />
                {/* The menu lays its forms out as its own rows (display: contents), so the
                    field's box is this element, not the form. */}
                <div className="mt-1 border-t border-divider px-3 pt-2 pb-2">
                  <label className={cn('m-0 block', LABEL)}>
                    {/* A goal for no day is put on the day the time is for, and says so. */}
                    {group.day
                      ? 'Set a time'
                      : (openDays[0]?.day ?? today) === today
                        ? 'Set a time today'
                        : `Set a time on ${openDays[0].label}`}
                    <span className="mt-1.5 flex items-center gap-2">
                      <TimeField
                        name="startLocal"
                        required
                        className="h-9 min-h-9 w-auto min-w-0 flex-1 rounded-md px-2 text-body font-medium tracking-normal text-ink"
                      />
                      <button className="h-9 flex-none cursor-pointer rounded-md border border-border bg-surface px-3 text-small font-semibold tracking-normal text-ink normal-case hover:bg-subtle">
                        Set
                      </button>
                    </span>
                  </label>
                </div>
              </ActionForm>
            )}
            {(moveDays.length > 0 || !timed) && (
              <div role="none" className="my-1 border-t border-divider" />
            )}
            {group.kind !== 'today' &&
              openDays.some((d) => d.day === today) && (
                <ActionForm
                  action={startGoalAction}
                  label={`Start ${g.title} now`}
                  toast
                >
                  <input type="hidden" name="goalId" value={g.id} />
                  <button
                    className={MENU_ITEM}
                    aria-label={`Start now: ${g.title}`}
                  >
                    Start
                  </button>
                </ActionForm>
              )}
            {/* The week's Big 3 (WI-179): a star on, while fewer than three are chosen, or off. */}
            {(g.big != null || bigRoom) && (
              <ActionForm action={weekGoalAction} broadcast="week">
                <input type="hidden" name="id" value={g.id} />
                <button
                  className={MENU_ITEM}
                  name="op"
                  value={g.big != null ? 'unbig' : 'big'}
                >
                  {g.big != null ? 'Take off the Big 3' : 'Make it a Big 3'}
                </button>
              </ActionForm>
            )}
            {/* Always offered (2026-12-05): a goal with work logged answers why it stays. */}
            <ActionForm action={weekGoalAction} broadcast="week">
              <input type="hidden" name="id" value={g.id} />
              <button
                className={MENU_ITEM_DANGER}
                name="op"
                value="remove"
                aria-label={`Remove: ${g.title}`}
              >
                Remove
              </button>
            </ActionForm>
          </MoreMenu>
        </div>
      )}
      {/* A goal ticked by mistake can be taken back on the day it was finished; a finished
          goal is never removed (WI-156, the owner's rule of 2026-12-07). */}
      {g.done &&
        g.kind === 'own' &&
        !g.progress &&
        !goalChangeRefused(g, 'undo', { over, today, zone }) && (
          <div className="flex flex-none items-center">
            <MoreMenu label={`More for ${g.title}`} room>
              <ActionForm action={weekGoalAction} broadcast="week">
                <input type="hidden" name="id" value={g.id} />
                <button
                  className={MENU_ITEM}
                  name="op"
                  value="undo"
                  aria-label={`Not done: ${g.title}`}
                >
                  Not done
                </button>
              </ActionForm>
            </MoreMenu>
          </div>
        )}
    </li>
  );
}
