import Link from 'next/link';
import { isDeleted } from '@/features/deletes/domain';
import { openTemplates } from '@/features/schedule/templates';
import { Briefcase, ChevronLeft, ChevronRight } from 'lucide-react';
import { formatInTimeZone } from 'date-fns-tz';
import { Disclosure } from '@/components/disclosure';
import { PageShortcuts } from '@/components/shortcuts';
import { CategoryIcon } from '@/components/category-icon';
import { DateJump } from '@/components/date-jump';
import { blockSyncView } from '@/features/calendar/domain';
import { owner } from '@/server/db';
import { dayKey, hhmm } from '@/lib/time';
import { dateInput } from '@/features/schedule/domain';
import { weekDays, shiftDay } from '@/lib/day';
import { RoutineForm, CategoryOptions } from '@/features/schedule/forms';
import { BlockRowShell } from '@/features/schedule/block-row';
import {
  blockFacts,
  blockResolution,
  blockTitle,
  formatDuration,
  resolutionText,
  rowMeta,
} from '@/features/schedule/row';
import { PanelButton, SidePanel } from '@/components/side-panel';
import { PrepareNextWeekForm } from '@/features/review/forms';
import {
  dayName,
  groupName,
  weekGroups,
  weekRange,
} from '@/features/schedule/week-list';
import { UtilityMenu } from '@/components/utility-menu';
import { isFocusCategory } from '@/lib/categories';
import { planPage } from '@/features/schedule/page-data';
import { FeedbackOutlet } from '@/components/feedback-outlet';
import { RumiPose } from '@/features/agent/pose';
import { plural } from '@/lib/copy';
import { weekdayDate } from '@/lib/time';
import { targets } from '@/features/goals/service';
import { roadmapList } from '@/features/roadmap/service';
import { TargetCard, TargetsPanel } from '@/features/roadmap/target-card';
import { weekGoals } from '@/features/week/page-data';
import {
  MAX_WEEK_GOALS,
  lastWeekLine,
  unsettled,
  weekFact,
  weekLine,
} from '@/features/week/domain';
import { AddWeekGoal } from '@/features/week/add-form';
import { LastWeek } from '@/features/week/carry';
import { WeekGoalList } from '@/features/quicklog/goal-list';
import { AddGoalForm } from '@/features/quicklog/goal-form';
export const metadata = { title: 'Goal' };

const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const label = (day: string, pattern: string) =>
  formatInTimeZone(new Date(`${day}T12:00:00Z`), 'UTC', pattern);
const statusText = {
  CONNECTED: 'connected',
  REAUTH_REQUIRED: 'reconnect required',
  ERROR: 'needs attention',
  DISCONNECTED: 'not connected',
} as const;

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
  // week what last week left open and what the roadmaps offer next.
  const [page, weekRows, lastRows, targetSet, roadmaps] = await Promise.all([
    planPage(user, today, days),
    weekGoals(user, days[0], now),
    thisWeekShown
      ? weekGoals(user, shiftDay(thisWeek[0], -7), now)
      : Promise.resolve([]),
    targets(user, now),
    thisWeekShown ? roadmapList(user, now) : Promise.resolve([]),
  ]);
  const { routines, plans, goals, connection, generationError, rounds, study } =
    page;
  const listed = weekRows.filter((g) => g.listed);
  const fact = weekFact(weekRows, days[0], today);
  const left = unsettled(lastRows);
  const lastLine = lastWeekLine(lastRows);
  const taken = new Set(weekRows.map((g) => g.target));
  const suggestions = roadmaps
    .filter((r) => !r.archivedAt && r.next)
    .map((r) => ({
      target: `lesson:${r.next!.id}`,
      title: r.next!.title,
      source: r.title,
    }))
    .filter((x) => !taken.has(x.target))
    .slice(0, 5);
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
  const weekBlocks = plans.flatMap((p) => p.blocks);
  // No routine and nothing this week: one card that starts the plan, not seven empty days.
  const empty = !routines.length && !weekBlocks.length;
  const dayLine = (day: string) => {
    const plan = planOf(day);
    const facts = blockFacts(plan?.blocks ?? [], now);
    if (!facts.planned)
      return plan?.generatedAt || day <= thisWeek[6]
        ? 'Nothing planned'
        : 'Not planned yet';
    return `${plural(facts.planned, 'goal')} · ${formatDuration(facts.plannedMinutes)} planned`;
  };
  // The week as one list (WI-083): days with blocks and today on their own, empty neighbours
  // merged into one line.
  const groups = weekGroups(
    days.map((day) => ({
      day,
      blocks: planOf(day)?.blocks ?? [],
      line: dayLine(day),
    })),
    today,
  );
  return (
    <>
      <CategoryOptions />
      <PageShortcuts
        shortcuts={[
          { key: 'n', label: 'Add a goal', press: 'add-block' },
          { key: 'r', label: 'Routines', press: 'routines' },
        ]}
        prev={`/calendar?date=${shiftDay(days[0], -7)}`}
        next={`/calendar?date=${shiftDay(days[0], 7)}`}
      />
      <header className="today-head">
        <div className="today-head-row">
          <div className="today-title">
            <h1>Goal</h1>
            <span className="today-date">{weekRange(days)}</span>
            <nav className="day-nav" aria-label="Week navigation">
              <Link
                className="button secondary small day-nav-step"
                href={`/calendar?date=${shiftDay(days[0], -7)}`}
                aria-label="Previous week"
                prefetch={false}
              >
                <ChevronLeft size={16} aria-hidden="true" />
              </Link>
              <Link
                className="button secondary small day-nav-step"
                href={`/calendar?date=${shiftDay(days[0], 7)}`}
                aria-label="Next week"
                prefetch={false}
              >
                <ChevronRight size={16} aria-hidden="true" />
              </Link>
              {!thisWeekShown && (
                <Link
                  className="button secondary small"
                  href="/calendar"
                  prefetch={false}
                >
                  This week
                </Link>
              )}
            </nav>
          </div>
          {/* The date field and the routines behind one More, as on Today (WI-083). */}
          <UtilityMenu>
            <span className="today-util-date">
              <DateJump
                key={selected}
                value={selected}
                path="/calendar"
                label="Open the week containing a date"
              />
            </span>
            <PanelButton
              panel="routines"
              className="button secondary"
              data-shortcut="routines"
            >
              {routines.length
                ? `Routines · ${routines.length}`
                : 'Add routine'}
            </PanelButton>
          </UtilityMenu>
        </div>
      </header>
      {generationError && (
        <p role="alert" className="form-message mb-5">
          This week could not be planned from your routines: {generationError}
        </p>
      )}
      <FeedbackOutlet channel="week" className="mb-3" />
      <TargetCard
        goals={targetSet.goals}
        lead={targetSet.lead}
        chosenId={targetSet.chosenId}
        today={today}
        pose={<RumiPose pose="goal-flag" size={64} className="flex-none" />}
      />
      <section
        className="card mb-5 flex flex-col gap-3 p-5"
        aria-labelledby="week-goals-heading"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 id="week-goals-heading" className="m-0">
            {thisWeekShown ? 'This week’s goals' : 'The week’s goals'}
          </h2>
          <p className="m-0 text-[0.9rem] text-ink-2">
            {weekLine(fact) ??
              (weekOver ? 'None were chosen' : 'None chosen yet')}
          </p>
        </div>
        {thisWeekShown && lastLine && (
          <LastWeek
            weekStart={shiftDay(thisWeek[0], -7)}
            line={lastLine}
            titles={left.map((g) => g.title)}
          />
        )}
        <WeekGoalList
          goals={listed}
          today={today}
          zone={user.timezone}
          mode={weekOver ? 'past' : 'goal'}
          days={openDays}
        />
        {!weekOver && (
          <AddWeekGoal
            weekStart={days[0]}
            room={MAX_WEEK_GOALS - listed.length}
            suggestions={thisWeekShown ? suggestions : []}
          />
        )}
      </section>
      {empty ? (
        <section
          className="card setup-card"
          aria-labelledby="plan-empty-heading"
        >
          <p className="eyebrow">Start here</p>
          <h2 id="plan-empty-heading">No routines yet</h2>
          <p>
            A routine fills every week from here on: what, which days, what
            time. Start with one.
          </p>
          <PanelButton
            panel="routines"
            className="button"
            data-shortcut="routines"
          >
            Add your first routine
          </PanelButton>
        </section>
      ) : (
        <>
          <nav className="week-strip" aria-label="Days of the week">
            {days.map((day, index) => {
              const n = planOf(day)?.blocks.filter(
                (b) => b.status !== 'CANCELLED',
              ).length;
              const group = groups.find(
                (g) => g.days[0] <= day && day <= g.days[g.days.length - 1],
              );
              return (
                <a
                  key={day}
                  href={`#day-${group?.days[0] ?? day}`}
                  className={`week-chip${day === today ? ' is-today' : ''}`}
                  aria-current={day === today ? 'date' : undefined}
                >
                  <strong>
                    {WEEKDAY[(index + 1) % 7]} {label(day, 'd')}
                  </strong>
                  <span className="muted">{n || '—'}</span>
                </a>
              );
            })}
          </nav>
          <div className="today-workspace is-today plan-workspace">
            <section
              className="agenda is-compact plan-list"
              aria-label="The week's plan"
            >
              <ol className="plain-list agenda-rows">
                {groups.map((group) => {
                  const first = group.days[0];
                  const name = groupName(group);
                  return [
                    <li
                      key={`day-${first}`}
                      id={`day-${first}`}
                      className={`plan-dayline${group.isToday ? ' is-today' : ''}`}
                    >
                      <h2>
                        {group.days.length > 1 ? (
                          name
                        ) : (
                          <Link href={`/today?date=${first}`} prefetch={false}>
                            {name}
                          </Link>
                        )}
                      </h2>
                      <span className="plan-dayline-meta">
                        {group.isToday ? `Today · ${group.line}` : group.line}
                      </span>
                      {group.isToday && (
                        <PanelButton
                          panel="add-block"
                          className="link-button plan-add"
                          data-shortcut="add-block"
                        >
                          + Add a goal
                        </PanelButton>
                      )}
                    </li>,
                    ...group.blocks.map((b) => {
                      const resolution = blockResolution(b, now);
                      const sync = syncing
                        ? blockSyncView(
                            b,
                            connection.calendarId,
                            connection.excludedCategories,
                          )
                        : null;
                      const google =
                        sync && sync !== 'Synced' && sync !== 'Not synced'
                          ? ` · Google: ${sync.toLowerCase()}`
                          : '';
                      const round = roundOf(b);
                      const title = blockTitle(b, round);
                      return (
                        <BlockRowShell
                          key={b.id}
                          resolution={resolution}
                          unresolved={
                            resolution === 'not-recorded' ||
                            resolution === 'needs-update'
                          }
                          time={hhmm(b.plannedStart, user.timezone)}
                          icon={
                            round ? (
                              <Briefcase
                                size={16}
                                aria-hidden="true"
                                className="category-icon"
                              />
                            ) : (
                              <CategoryIcon category={b.category} size={16} />
                            )
                          }
                          title={title}
                          quiet={!round && !isFocusCategory(b.category, study)}
                          meta={`${rowMeta(b, round, now, user.timezone)}${google}`}
                          status={resolutionText[resolution]}
                          side={
                            <Link
                              className="agenda-details"
                              href={`/today?date=${first}#block-${b.id}`}
                              aria-label={`Open ${title} on Today, ${dayName(first)}`}
                              prefetch={false}
                            >
                              <ChevronRight size={18} aria-hidden="true" />
                            </Link>
                          }
                        />
                      );
                    }),
                  ];
                })}
              </ol>
              {unplanned && (
                <div className="week-prepare">
                  <PrepareNextWeekForm monday={days[0]} />
                </div>
              )}
            </section>
            <aside className="today-rail" aria-label="This week and routines">
              {/* Routines as a card that opens the panel (WI-083), like This week opens Plan. */}
              <section
                className="card rail-card routines-card"
                aria-labelledby="routines-heading"
              >
                <div className="week-card-head">
                  <h2 id="routines-heading">Routines</h2>
                  <span className="muted">
                    {routines.length
                      ? `${routines.filter((r) => r.enabled).length} on`
                      : 'none yet'}
                  </span>
                </div>
                {routines.length ? (
                  <ul className="plain-list routine-list">
                    {routines.slice(0, 5).map((r) => (
                      <li key={r.id}>
                        <span className="routine-list-title">{r.title}</span>
                        <span className="muted">
                          {r.weekdays.map((d) => WEEKDAY[d]).join(' ')} ·{' '}
                          {r.startLocal}
                          {r.enabled ? '' : ' · Paused'}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="week-line">
                    A routine fills every week from here on.
                  </p>
                )}
                <PanelButton
                  panel="routines"
                  className="link-button rail-card-link"
                >
                  {routines.length ? 'Routines' : 'Add routine'}{' '}
                  <ChevronRight size={14} aria-hidden="true" />
                </PanelButton>
              </section>
              <p className="status-line plan-status">
                <span>
                  Google Calendar{' '}
                  {syncing ? statusText[connection.status] : 'not connected'}
                </span>
                <Link
                  prefetch={false}
                  className="link"
                  href="/settings#google-heading"
                >
                  {syncing ? 'Manage in Settings' : 'Connect in Settings'}
                </Link>
              </p>
            </aside>
          </div>
          {/* Adding a goal from Goal (WI-152): the same form as on Today, with its day. */}
          {!weekOver && (
            <SidePanel id="add-block" title="Add a goal" variant="modal">
              <AddGoalForm
                day={openDays[0].day}
                today={today}
                room={listed.length < MAX_WEEK_GOALS}
                days={openDays}
              />
            </SidePanel>
          )}
        </>
      )}
      <SidePanel id="routines" title="Routines">
        <div className="routines-panel">
          <Disclosure
            label="Add routine"
            variant={routines.length ? 'secondary' : 'primary'}
            defaultOpen={!routines.length}
            draft="routine:new"
          >
            <RoutineForm
              goals={goals}
              compact
              templates={openTemplates(routines)}
            />
          </Disclosure>
          {routines.map((r) => (
            <div key={r.id} className="routine-row">
              <div>
                <strong>{r.title}</strong>
                <p className="muted">
                  {r.weekdays.map((d) => WEEKDAY[d]).join(', ')} ·{' '}
                  {r.startLocal}–{r.endLocal}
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
            </div>
          ))}
        </div>
      </SidePanel>
      <TargetsPanel goals={targetSet.goals} />
    </>
  );
}
