import { cn } from '@/lib/utils';
import { PanelButton, SidePanel } from '@/components/side-panel';
import { LogWorkForm } from '@/features/quicklog/log-form';
import { Suspense } from 'react';
import { FirstRunToday } from '@/features/today/first-run';
import { CalendarAttention } from '@/features/calendar/panel';
import { FeedbackOutlet } from '@/components/feedback-outlet';
import { PageShortcuts } from '@/components/shortcuts';
import { owner } from '@/server/db';
import { shiftDay } from '@/lib/day';
import { CategoryOptions } from '@/features/schedule/forms';
import { ExecutionRefresh } from '@/features/execution/refresh';
import { Launcher } from '@/features/today/launcher';
import { Agenda } from '@/features/today/agenda';
import { NudgeCard } from '@/features/nudges/card';
import { DayPrintCard } from '@/features/day-print/print';
import { todayPage } from '@/features/today/page-data';
import { quietYesterday } from '@/features/today/domain';
import { TodayHead } from '@/features/today/sections/head';
import { GoalPanel } from '@/features/today/sections/goal-panel';
import { DayPanels } from '@/features/today/sections/day-panels';
import { aiConfig } from '@/lib/env';
import { HomeHello } from '@/features/today/home-card';
import { Plus } from 'lucide-react';
import { DoneBanner } from '@/features/today/done-banner';
import {
  DoneHero,
  EmptyHero,
  GoalHero,
  PassedHero,
} from '@/features/today/hero';
import { UntimedGoals } from '@/features/today/untimed';
import { JobSteps } from '@/features/jobs/day-steps';
import { OwnReminders } from '@/features/notifications/own-reminders';
import { WeekSide } from '@/features/today/week-side';
import { AddGoalForm } from '@/features/quicklog/goal-form';
import { MAX_WEEK_GOALS } from '@/features/week/domain';
import { buttonProps } from '@/components/ui/button-class';
import {
  FORM_MESSAGE,
  TODAY_WORKSPACE,
  TODAY_WORKSPACE_RAIL,
  ui,
} from '@/components/ui/classes';

export const metadata = { title: 'Home' };

/**
 * Today (WI-020; reshaped in WI-152, ADR-036): a short header card (greeting, quotation, the
 * one streak), where the week stands, the goal that is on or next with its one action, the
 * day's goals as a list, and this week's goals beside it. What needs attention is behind the
 * bell; the review, activity and notes open in panels. Its reads come from one loader (WI-128);
 * the streamed parts keep their own Suspense.
 */
export default async function Today({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const v = await todayPage(await owner(), await searchParams, new Date());
  const { user, now, day, today, isToday, state, hero } = v;
  const passed =
    hero?.kind === 'passed'
      ? (v.blocks.find((b) => b.id === hero.blockId) ?? null)
      : null;
  const heroGoal =
    hero?.kind === 'goal'
      ? (v.week.find((g) => g.id === hero.goalId) ?? null)
      : null;
  // This week's goals that are open and not yet on today's list: they can be chosen for today.
  const weekOpen = v.week.filter((g) => g.listed && !g.done).length;
  const live =
    state &&
    (state.kind === 'running' ||
      state.kind === 'current' ||
      state.kind === 'next')
      ? state
      : null;
  // Yesterday had goals and none was recorded: they stay one link from being let go.
  const quietDay = v.facts && quietYesterday(v.facts) ? v.yesterday : null;
  // One place, two names (2026-12-04): a look at the day while it is open, its close from
  // the evening, and its edit once closed.
  const reviewName = v.reviewed
    ? 'Day closed · edit'
    : v.closing
      ? 'Close the day'
      : 'See my day';
  // The goal that is on or next is the first, large row of the day's one card; its own row
  // in the list below is not shown a second time (Home, 2026-12-04).
  const heroBlockId =
    hero?.kind === 'launcher'
      ? v.launcherBlockId
      : hero?.kind === 'passed'
        ? (passed?.id ?? null)
        : null;
  const top = !isToday ? null : hero?.kind === 'launcher' && live ? (
    <div className="border-y border-divider bg-primary-soft">
      <Launcher
        state={live}
        blocks={v.blocks}
        rounds={v.rounds}
        zone={user.timezone}
        now={now}
      />
    </div>
  ) : hero?.kind === 'passed' && passed ? (
    <PassedHero
      block={passed}
      goal={
        v.week.find((g) => g.kind === 'own' && g.id === passed.weekGoalId) ??
        null
      }
      zone={user.timezone}
      practice={user.practiceOn}
    />
  ) : hero?.kind === 'goal' && heroGoal ? (
    <GoalHero goal={heroGoal} tomorrow={shiftDay(today, 1)} />
  ) : hero?.kind === 'empty' ? (
    <EmptyHero weekOpen={weekOpen} rumi={!!aiConfig()} quietDay={quietDay} />
  ) : hero?.kind === 'done' ? (
    <DoneHero
      done={v.goalsToday.done}
      planned={v.goalsToday.planned}
      weekOpen={weekOpen}
      quietDay={quietDay}
    />
  ) : null;
  return (
    <>
      <ExecutionRefresh />
      <PageShortcuts
        shortcuts={[
          { key: 'n', label: 'Add a goal', press: 'add-block' },
          { key: 's', label: 'Start the current goal', press: 'start' },
          { key: 't', label: 'Go to today', href: '/today' },
        ]}
        prev={`/today?date=${shiftDay(day, -1)}`}
        next={`/today?date=${shiftDay(day, 1)}`}
      />
      <CategoryOptions kinds={v.kinds} />
      {/* WI-149: work can be logged from the first day, before any routine exists. */}
      {v.firstRun && (
        <>
          <p className="mb-4 text-right">
            <PanelButton panel="log-work" {...buttonProps({ variant: 'link' })}>
              Already worked today? Record it
            </PanelButton>
          </p>
          <SidePanel id="log-work" title="Did something else" variant="modal">
            <LogWorkForm />
          </SidePanel>
        </>
      )}
      {v.firstRun ? (
        <FirstRunToday
          user={user}
          day={day}
          bounds={v.bounds}
          target={v.nearestGoal}
          name={user.name}
        />
      ) : (
        <>
          <TodayHead v={v} />
          {isToday && <GoalPanel v={v} />}
          {v.generationError && (
            <p
              role="alert"
              className={ui(FORM_MESSAGE, 'mb-5')}
              data-ui="form-message"
            >
              This week could not be planned: {v.generationError}. Check your
              routines on Goal.
            </p>
          )}
          {/* Greeting, quotation and the one streak: no card, nothing repeated. */}
          {isToday && <HomeHello v={v} />}
          {/* The morning brief stays on Today (WI-152). Outside the card: the answer stays
              visible after the card closes. */}
          {isToday && <FeedbackOutlet channel="nudge" className="mb-4" />}
          {v.nudge && (
            <NudgeCard nudge={v.nudge} day={day} block={v.nudgeBlock} />
          )}
          {/* The Day Print (WI-033): a closed past day's records as a picture, unless removed. */}
          <FeedbackOutlet channel="day-print" className="mb-4" />
          {v.closedPrint && !isToday && (
            <DayPrintCard
              model={v.closedPrint}
              day={day}
              isToday={isToday}
              ask={user.dayPrint == null}
            />
          )}
          <Suspense fallback={null}>
            <CalendarAttention user={user} />
          </Suspense>
          <div
            // The shell's rule finds Home's own day by this, to give its card the gutter's room.
            data-home-day={isToday || undefined}
            className={cn(
              isToday ? TODAY_WORKSPACE_RAIL : TODAY_WORKSPACE,
              // The day's card is the page: the side column is three short facts (2026-12-05).
              isToday &&
                (v.week.length
                  ? 'min-[1100px]:grid-cols-[minmax(0,1fr)_256px] min-[1100px]:gap-x-10'
                  : // No goals for the week yet: the day takes the whole width, the facts go under it.
                    "grid-cols-[minmax(0,1fr)] [grid-template-areas:'launcher'_'agenda'_'rail'] grid-rows-none"),
            )}
          >
            <Agenda
              keepDone={v.keepDone}
              entries={v.entries}
              blocks={v.blocks}
              day={day}
              today={today}
              zone={user.timezone}
              now={now}
              goals={v.goals}
              kinds={v.kinds}
              launcherBlockId={v.launcherBlockId}
              counted={Object.fromEntries(
                v.blocks.flatMap((b) => {
                  const g = b.weekGoalId
                    ? v.week.find((w) => w.id === b.weekGoalId)
                    : undefined;
                  return g?.kind === 'own' && g.progress?.left
                    ? [
                        [
                          b.id,
                          {
                            goalId: g.id,
                            title: g.title,
                            left: g.progress.left,
                            unit: g.unit ?? null,
                          },
                        ],
                      ]
                    : [];
                }),
              )}
              targets={v.targets}
              hasRoutines={v.routines > 0}
              heroBlockId={heroBlockId}
              count={
                isToday && v.goalsToday.planned
                  ? `${v.goalsToday.done} of ${v.goalsToday.planned} done`
                  : null
              }
              top={
                <>
                  {/* A goal just finished is said once, in one line, inside the day. */}
                  {v.banner && <DoneBanner banner={v.banner} />}
                  {top}
                </>
              }
              review={
                day <= today ? (
                  <PanelButton
                    panel="review"
                    {...buttonProps(
                      { variant: 'link' },
                      'text-[0.85rem] font-semibold',
                    )}
                  >
                    {reviewName}
                  </PanelButton>
                ) : null
              }
              footer={
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-divider px-5 py-3">
                  {/* The empty day already offers Add a goal as its one primary. */}
                  {hero?.kind !== 'empty' && (
                    <PanelButton
                      panel="add-block"
                      {...buttonProps({ variant: 'secondary', size: 'small' })}
                      data-shortcut="add-block"
                    >
                      <Plus size={15} aria-hidden="true" /> Add a goal
                    </PanelButton>
                  )}
                  {isToday && (
                    <PanelButton
                      panel="log-work"
                      {...buttonProps(
                        { variant: 'link' },
                        'text-[0.92rem] font-semibold',
                      )}
                    >
                      Did something else
                    </PanelButton>
                  )}
                </div>
              }
              addForm={
                <AddGoalForm
                  day={day}
                  today={today}
                  room={v.week.filter((g) => g.listed).length < MAX_WEEK_GOALS}
                />
              }
              untimed={
                <>
                  <UntimedGoals
                    goals={v.untimed}
                    day={day}
                    today={today}
                    heroGoalId={hero?.kind === 'goal' ? hero.goalId : null}
                  />
                  {/* An application's step due today (WI-161): read from Jobs, never a goal. */}
                  <JobSteps steps={v.jobSteps} className="mb-2" />
                  {/* Outside the list: Done can take its last row away. */}
                  <FeedbackOutlet channel="job-steps" className="mb-2" />
                  {/* The owner's reminders still to ring today (WI-162, D19): not goals. */}
                  <OwnReminders rows={v.reminders} className="mb-2" />
                  <FeedbackOutlet channel="own-reminders" className="mb-2" />
                </>
              }
              untimedCount={
                v.untimed.length + v.jobSteps.length + v.reminders.length
              }
            />
            {isToday && <WeekSide v={v} />}
          </div>
          <DayPanels v={v} />
        </>
      )}
    </>
  );
}
