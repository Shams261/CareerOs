import { generateThroughSunday } from '@/features/schedule/service';
import { ensureRoutineGoals } from '@/features/week/service';
import { BigThreeStrip, LastWeekBigThree } from '@/features/week/big-three';
import { BigTicket } from '@/features/week/big-ticket';
import Link from 'next/link';
import { clockOf } from '@/lib/time-input';
import { BAR_TITLE, PAGE_TITLE } from '@/components/bar-title';
import { isDeleted } from '@/features/deletes/domain';
import { openTemplates } from '@/features/schedule/templates';
import { Briefcase, ChevronLeft, ChevronRight } from 'lucide-react';
import { Disclosure } from '@/components/disclosure';
import { PageShortcuts } from '@/components/shortcuts';
import { CategoryIcon } from '@/components/category-icon';
import { blockSyncView } from '@/features/calendar/domain';
import { owner } from '@/server/db';
import { clockTime, dayKey } from '@/lib/time';
import { dateInput } from '@/features/schedule/domain';
import { weekDays, shiftDay } from '@/lib/day';
import {
  RoutineForm,
  CategoryOptions,
  GoalRowControls,
} from '@/features/schedule/forms';
import { deleteRoutineAction } from '@/features/schedule/actions';
import { ConfirmDelete } from '@/components/confirm-delete';
import { cn } from '@/lib/utils';
import { BlockRowShell, BlockRows } from '@/features/schedule/block-row';
import {
  blockResolution,
  blockTitle,
  resolutionText,
  rowMeta,
} from '@/features/schedule/row';
import { PanelButton, SidePanel } from '@/components/side-panel';
import { PrepareNextWeekForm } from '@/features/review/forms';
import { DraftWeekButton } from '@/features/agent/draft-button';
import { aiConfig } from '@/lib/env';
import { dayName, weekRange } from '@/features/schedule/week-list';
import { isFocusCategory } from '@/lib/categories';
import { planPage } from '@/features/schedule/page-data';
import { FeedbackOutlet } from '@/components/feedback-outlet';
import { plural } from '@/lib/copy';
import { weekdayDate } from '@/lib/time';
import { targets } from '@/features/goals/service';
import {
  ShortGoalPanel,
  TargetLine,
  TargetsPanel,
} from '@/features/roadmap/target-card';
import { weekBoard } from '@/features/week/board';
import { GoalBoard } from '@/features/quicklog/goal-board';
import { JobSteps } from '@/features/jobs/day-steps';
import { jobSteps } from '@/features/jobs/service';
import { dayJobSteps } from '@/features/jobs/domain';
import { GoalAddBar } from '@/features/quicklog/goal-add-bar';
import { weekGoals } from '@/features/week/page-data';
import {
  lastWeekLine,
  unsettled,
  doneRefused,
  workedMs,
  routineWeek,
  weekFact,
  bigThree,
  BIG_THREE,
  ticketFor,
} from '@/features/week/domain';
import { areasOf } from '@/features/areas/domain';
import { LastWeek, LastWeekLink } from '@/features/week/carry';
import { closeWeekWindow } from '@/features/week/close';
import { WeekExpress } from '@/features/week/express';
import { pathDays } from '@/features/week/path-domain';
import { streakOrNull } from '@/features/streak/service';
import { buttonProps } from '@/components/ui/button-class';
import {
  CARD_TITLE,
  CATEGORY_ICON,
  FORM_MESSAGE,
  MUTED,
  ui,
} from '@/components/ui/classes';
export const metadata = { title: 'Goal' };

const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** The week runs Monday to Sunday, so a routine's days are read in that order. */
const mondayFirst = (days: number[]) =>
  [...days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));

export default async function Calendar({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const user = await owner(),
    query = await searchParams,
    now = new Date(),
    today = dayKey(now, user.timezone),
    selected = dateInput.safeParse(query.date).success ? query.date! : today,
    days = weekDays(selected),
    thisWeek = weekDays(today);
  const thisWeekShown = days[0] === thisWeek[0];
  // Goal (WI-152): the Target, the week's goals with what is recorded on them, and for this
  // week what last week left open. The roadmaps' next items are no longer offered here (WI-178,
  // the owner's ask: "Next to study" had too many choices), so they are not read.
  const { jobs } = areasOf(user);
  // The week's job steps (WI-161, decision 4), from today to its Sunday.
  const stepRows =
    jobs && days[6] >= today ? jobSteps(user, days[6]) : Promise.resolve([]);
  // The week's days are planned, then each routine is linked as one goal of its week (WI-180),
  // before the week's goals are read.
  const link = () => ensureRoutineGoals(user, days[0], now).catch(() => 0);
  const planned = Promise.all([
    generateThroughSunday(user, today).catch(() => false),
    link(),
  ]).then(([made]) => (made ? link() : 0));
  const [page, weekRows, lastRows, targetSet, streak] = await Promise.all([
    planPage(user, today, days),
    planned.then(() => weekGoals(user, days[0], now)),
    thisWeekShown
      ? weekGoals(user, shiftDay(thisWeek[0], -7), now)
      : Promise.resolve([]),
    targets(user, now),
    // WI-170: the week path reads the streak's counted days (the header's own read).
    streakOrNull(user, now),
  ]);
  const {
    routines,
    plans,
    goals,
    connection,
    generationError,
    rounds,
    study,
    kinds,
  } = page;
  const left = unsettled(lastRows);
  const lastLine = lastWeekLine(lastRows);
  // The days a goal of this week can still go on: today to its Sunday.
  const openDays = days
    .filter((d) => d >= today)
    .map((d) => ({ day: d, label: d === today ? 'Today' : weekdayDate(d) }));
  const weekOver = days[6] < today;
  const syncing = connection && connection.status !== 'DISCONNECTED';
  const roundOf = (b: { interviewRoundId: string | null }) => {
    const r = rounds.find((x) => x.id === b.interviewRoundId);
    return r ? { title: r.title, company: r.application.company } : null;
  };
  // Deleted blocks (WI-060) stay only for the calendar sync and Undo.
  for (const p of plans) p.blocks = p.blocks.filter((b) => !isDeleted(b));
  const planOf = (day: string) =>
    plans.find((p) => p.date.toISOString().slice(0, 10) === day);
  const unplanned = days.some(
    (day) => day > thisWeek[6] && !planOf(day)?.generatedAt,
  );
  const draftable =
    !!aiConfig() &&
    days[0] === shiftDay(thisWeek[0], 7) &&
    days.every((day) => !!planOf(day)?.generatedAt);
  const weekBlocks = plans.flatMap((p) => p.blocks);
  // Every goal of the week, and each routine as one goal (WI-178, the owner's decisions of
  // 2026-12-14), from the rows this page already read.
  const routineGoals = routineWeek(
    weekBlocks
      .filter((b) => b.routineKey && !b.weekGoalId && b.status !== 'CANCELLED')
      .map((b) => ({
        routineKey: b.routineKey!,
        title: b.title,
        done: b.status === 'COMPLETED',
      })),
  );
  const fact = weekFact([...weekRows, ...routineGoals], days[0], today);
  const ticket = thisWeekShown ? ticketFor(weekRows, now, user.timezone) : null;
  // A time is on its plan's day, the rule Home and the week's goals read (WI-167, T2-9): after
  // a timezone change a goal near midnight is under one day on both pages, never two.
  const planDay = new Map(
    plans.map((p) => [p.id, p.date.toISOString().slice(0, 10)]),
  );
  const dayOf = (b: (typeof weekBlocks)[number]) =>
    planDay.get(b.dailyPlanId) ?? dayKey(b.plannedStart, user.timezone);
  // One list for the week (2026-12-05): each goal once, under its day; a planned row that is
  // no goal's occurrence under its day too; the days already past in one fold.
  const steps = await stepRows;
  const stepsOn = new Map(
    days
      .filter((d) => d >= today)
      .map((d) => [d, dayJobSteps(steps, d, today)] as const)
      .filter(([, list]) => list.length),
  );
  const board = weekBoard({
    alsoDays: new Set(stepsOn.keys()),
    goals: weekRows,
    blocks: weekBlocks
      .filter((b) => b.status !== 'CANCELLED')
      .map((b) => ({
        ...b,
        day: dayOf(b),
        start: b.plannedStart,
      })),
    days,
    today,
  });
  const blockRow = (b: (typeof weekBlocks)[number], withDay = false) => {
    const resolution = blockResolution(b, now);
    const sync = syncing
      ? blockSyncView(b, connection.calendarId, connection.excludedCategories)
      : null;
    const google =
      sync && sync !== 'Synced' && sync !== 'Not synced'
        ? ` · Google: ${sync.toLowerCase()}`
        : '';
    const round = roundOf(b);
    const title = blockTitle(b, round);
    const day = dayOf(b);
    // A done row says nothing under it (WI-178): its status and struck title say it.
    const meta = [
      resolution === 'done' ? '' : rowMeta(b, round, now, user.timezone),
      google.replace(/^ · /, ''),
    ]
      .filter(Boolean)
      .join(' · ');
    return (
      <BlockRowShell
        key={b.id}
        resolution={resolution}
        unresolved={
          resolution === 'not-recorded' || resolution === 'needs-update'
        }
        // A row of an earlier day says which day it was.
        time={`${withDay ? `${dayName(day)} · ` : ''}${clockTime(b.plannedStart, user.timezone)}`}
        icon={
          round ? (
            <Briefcase
              size={16}
              aria-hidden="true"
              className={CATEGORY_ICON}
              data-ui="category-icon"
            />
          ) : (
            <CategoryIcon category={b.category} size={16} />
          )
        }
        title={title}
        compact
        quiet={!round && !isFocusCategory(b.category, study)}
        meta={meta}
        // "Skipped: Let go · Skipped" said it twice.
        status={
          // "Time passed, nothing recorded · Not recorded" said it twice as well.
          meta.startsWith(resolutionText[resolution]) ||
          resolution === 'not-recorded'
            ? ''
            : resolutionText[resolution]
        }
        // Start, Done and ⋯ here (WI-178): a goal on Goal never sends the owner to Home.
        side={
          day >= today ? (
            <GoalRowControls
              block={b}
              canStart={day === today}
              canDelete={!b.sessions.length}
              // Done by the one rule (WI-182): on its day, once its time is done.
              doneAt={
                !round &&
                doneRefused(
                  {
                    day,
                    start: b.plannedStart,
                    end: b.plannedEnd,
                    workedMs: workedMs(b.sessions, now),
                  },
                  now,
                  user.timezone,
                )
                  ? day !== today
                    ? `on ${weekdayDate(day)}`
                    : b.sessions.length
                      ? 'when its timer ends'
                      : `at ${clockTime(b.plannedEnd, user.timezone)}`
                  : null
              }
            />
          ) : null
        }
      />
    );
  };
  // One number on every page (WI-166, the final audit's T2-5): the week's listed goals
  // (`weekFact`), as on Home, Progress, Rumi and the reminders. A goal for one day only is
  // still in the list under its day; it is that day's, not one of the week's.
  const shown = { total: fact.total, done: fact.done };
  return (
    <>
      <CategoryOptions kinds={kinds} />
      <PageShortcuts
        shortcuts={[
          { key: 'n', label: 'Add a goal', press: 'add-block' },
          { key: 'r', label: 'Routines', press: 'routines' },
        ]}
        prev={`/calendar?date=${shiftDay(days[0], -7)}`}
        next={`/calendar?date=${shiftDay(days[0], 7)}`}
      />
      <header className={BAR_TITLE}>
        <h1 className={PAGE_TITLE}>Goal</h1>
        <nav className="flex items-center gap-1" aria-label="Week navigation">
          <Link
            {...buttonProps(
              { variant: 'secondary', size: 'small' },
              'inline-grid min-w-9 place-items-center px-0 phone:min-h-10 phone:min-w-10',
            )}
            href={`/calendar?date=${shiftDay(days[0], -7)}`}
            aria-label="Previous week"
            prefetch={false}
          >
            <ChevronLeft size={16} aria-hidden="true" />
          </Link>
          {/* The arrows sit around what they change, as on Home. */}
          <span className="min-w-[8.6rem] px-1.5 text-center text-body whitespace-nowrap text-ink-2">
            {weekRange(days)}
          </span>
          <Link
            {...buttonProps(
              { variant: 'secondary', size: 'small' },
              'inline-grid min-w-9 place-items-center px-0 phone:min-h-10 phone:min-w-10',
            )}
            href={`/calendar?date=${shiftDay(days[0], 7)}`}
            aria-label="Next week"
            prefetch={false}
          >
            <ChevronRight size={16} aria-hidden="true" />
          </Link>
          {!thisWeekShown && (
            <Link
              {...buttonProps({ variant: 'secondary', size: 'small' })}
              href="/calendar"
              prefetch={false}
            >
              This week
            </Link>
          )}
        </nav>
      </header>
      {generationError && (
        <p
          role="alert"
          className={ui(FORM_MESSAGE, 'mb-5')}
          data-ui="form-message"
        >
          This week could not be planned from your routines: {generationError}
        </p>
      )}
      <TargetLine lead={targetSet.lead} short={targetSet.short} today={today} />
      {/* WI-170 (the owner's choice of 2026-12-13): the week as the Weekly Express, the page's one poster. */}
      {/* Only where the streak can say each day: read, and within its 400 days. */}
      {streak && days[0] <= today && days[0] >= shiftDay(today, -400) && (
        <WeekExpress
          days={days}
          path={pathDays(days, today, streak.counted, streak.bridged)}
          today={today}
          done={fact.done}
          total={fact.total}
          zone={user.timezone}
          now={now}
          current={thisWeekShown}
        />
      )}
      <FeedbackOutlet channel="week" className="mb-3" />
      {/* A routine's row answers on "blocks" (Done, Skip, Remove with its Undo; WI-178). */}
      <FeedbackOutlet channel="blocks" className="mb-3" />
      {/* One card is the week (2026-12-05): what is left, the one way to add, and every goal
          once under its day. */}
      <section
        // A light card (WI-170): the week path above is the page's one poster.
        className="mb-4 rounded-lg border border-border bg-surface [box-shadow:var(--shadow-sm)]"
        aria-labelledby="week-goals-heading"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-5 pt-4 phone:px-4">
          {/* One name for the list (WI-178, the owner's ask of 2026-12-14): the week's goals,
              today's among them, the routines too; the count beside it. */}
          <h2 id="week-goals-heading" className={cn('m-0', CARD_TITLE)}>
            {thisWeekShown ? 'This week’s goals' : 'The week’s goals'}
            {!shown.total && (
              <span className="font-normal text-meta">
                {weekOver ? ': none were chosen' : ': none yet'}
              </span>
            )}
          </h2>
          {shown.total > 0 && (
            <p className="m-0 text-row-2 text-meta tabular-nums">
              {shown.done} of {shown.total} done
              {fact.left > 0 && fact.daysLeft > 0
                ? ` · ${plural(fact.daysLeft, 'day')} left`
                : ''}
            </p>
          )}
        </div>
        {/* The week's Big 3, three tickets above the list (WI-179). */}
        {/* A Big 3 finished a moment ago gives its ticket here, where Done was pressed. */}
        {ticket && (
          <div className="px-5 phone:px-4">
            <BigTicket ticket={ticket} />
          </div>
        )}
        {/* Last week's Big 3, said at the start of this one (WI-180). */}
        {thisWeekShown && (
          <LastWeekBigThree
            goals={lastRows}
            today={today}
            weekStart={days[0]}
          />
        )}
        <div id="big-three">
          <BigThreeStrip
            goals={weekRows}
            zone={user.timezone}
            over={weekOver}
            weekStart={days[0]}
          />
        </div>
        {!weekOver && (
          <div className="px-5 pt-3 pb-2 phone:px-4">
            <GoalAddBar
              weekStart={days[0]}
              days={openDays}
              week={thisWeekShown ? 'this week' : weekRange(days)}
            />
          </div>
        )}
        {thisWeekShown && lastLine && (
          <div className="px-5 phone:px-4">
            {/* Carried or dropped in Progress's Close the week (WI-174). From Sunday 17:00 that
                card closes this week, so last week's leftovers are still settled here. */}
            {closeWeekWindow(now, user.timezone).evening ? (
              <LastWeek
                weekStart={shiftDay(thisWeek[0], -7)}
                line={lastLine}
                titles={left.map((g) => g.title)}
              />
            ) : (
              <LastWeekLink line={lastLine} />
            )}
          </div>
        )}
        {/* Done on a job step answers here; the step's row may leave its day. */}
        <FeedbackOutlet channel="job-steps" className="mx-5 my-2 phone:mx-4" />
        <GoalBoard
          groups={board.groups}
          today={today}
          zone={user.timezone}
          openDays={openDays}
          over={weekOver}
          ahead={days[0] > today}
          bigRoom={bigThree(weekRows).length < BIG_THREE}
          renderBlock={(b) => blockRow(b)}
          renderDay={(d) =>
            stepsOn.has(d) ? (
              <JobSteps
                steps={stepsOn.get(d)!}
                className="border-t border-divider px-5 phone:px-4"
              />
            ) : null
          }
        />
        {board.earlier.length > 0 && (
          <div className="border-t border-divider px-5 py-2 phone:px-4">
            <Disclosure
              variant="link"
              label={`${thisWeekShown ? 'Earlier this week' : 'Planned that week'} · ${board.earlier.length}`}
            >
              {/* Rows of other days say the day before the time: "Mon 30 · 07:30" needs its own room. */}
              <div className="[&_[data-row]]:grid-cols-[118px_minmax(9rem,1fr)_minmax(0,auto)] phone:[&_[data-row]]:grid-cols-[108px_minmax(0,1fr)]">
                <BlockRows>
                  {board.earlier.map((b) => blockRow(b, true))}
                </BlockRows>
              </div>
            </Disclosure>
          </div>
        )}
        {/* Routines, one quiet line: they repeat every week by themselves. */}
        <p className="m-0 flex flex-wrap items-baseline gap-x-2 gap-y-1 border-t border-divider px-5 py-3 text-small text-meta phone:px-4">
          <span className="font-semibold text-ink-2">Every week</span>
          {routines.length ? (
            <span className="min-w-0 [overflow-wrap:anywhere]">
              {routines
                .slice(0, 3)
                .map(
                  (r) =>
                    `${r.title} · ${mondayFirst(r.weekdays)
                      .map((d) => WEEKDAY[d])
                      .join(
                        ' ',
                      )} · ${clockOf(r.startLocal)}${r.enabled ? '' : ' · paused'}`,
                )
                .join('  ·  ')}
              {routines.length > 3 ? ` · ${routines.length - 3} more` : ''}
            </span>
          ) : (
            <span>nothing repeats yet</span>
          )}
          <PanelButton
            panel="routines"
            {...buttonProps({ variant: 'link' })}
            data-shortcut="routines"
          >
            {routines.length ? 'Edit routines' : 'Add a routine'}
          </PanelButton>
        </p>
      </section>
      {unplanned && (
        <div className="mt-7">
          <PrepareNextWeekForm monday={days[0]} />
        </div>
      )}
      {/* WI-107, on Goal since WI-157: once next week is planned from the routines, Rumi
          drafts around them. It was the old review's Next week step. */}
      {draftable && (
        <div className="mt-7">
          <DraftWeekButton />
        </div>
      )}
      <SidePanel id="routines" title="Routines">
        <div>
          <FeedbackOutlet channel="routines" className="mb-3" />
          <Disclosure
            label="Add routine"
            variant={routines.length ? 'secondary' : 'primary'}
            defaultOpen={!routines.length}
            draft="routine:new"
          >
            <RoutineForm
              goals={goals}
              compact
              templates={openTemplates(routines, areasOf(user))}
            />
          </Disclosure>
          {routines.map((r) => (
            <div
              key={r.id}
              // A routine's row: its words, Edit and Delete on one line; an open form takes the
              // whole width under them. The first row keeps a gap under "Add routine".
              className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-4 gap-y-1 border-t border-border py-4 [&_[data-ui~=disclosure-panel]]:col-span-full [&>[data-ui~=disclosure]]:contents [[data-ui~=disclosure]+&]:mt-4 [[data-ui~=disclosure-panel]+&]:mt-4"
            >
              <div>
                <strong>{r.title}</strong>
                <p className={ui(MUTED, 'mt-0.5')}>
                  {mondayFirst(r.weekdays)
                    .map((d) => WEEKDAY[d])
                    .join(' ')}{' '}
                  · {clockOf(r.startLocal)}–{clockOf(r.endLocal)}
                  {r.enabled ? '' : ' · Paused'}
                </p>
              </div>
              <Disclosure
                variant="link"
                label="Edit"
                srLabel={`Edit routine ${r.title}`}
              >
                <RoutineForm routine={r} goals={goals} />
              </Disclosure>
              {/* One question, in place; then the routine is gone (2026-12-05). */}
              <div className="col-start-3 row-start-1 [&:has(form)]:col-span-full [&:has(form)]:col-start-1 [&:has(form)]:row-start-2">
                <ConfirmDelete
                  action={deleteRoutineAction}
                  id={r.id}
                  label="Delete"
                  name={`Delete routine ${r.title}`}
                  question={`Delete ${r.title}? Its goals from now on go too. Past days and recorded time stay.`}
                  broadcast="routines"
                />
              </div>
            </div>
          ))}
        </div>
      </SidePanel>
      <TargetsPanel
        goals={targetSet.goals}
        leadId={targetSet.lead?.id ?? null}
        chosenId={targetSet.chosenId}
        shortId={targetSet.short?.id ?? null}
      />
      <ShortGoalPanel short={targetSet.short} />
    </>
  );
}
