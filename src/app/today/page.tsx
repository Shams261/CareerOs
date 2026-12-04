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
import { HomeCard, WeekLine } from '@/features/today/home-card';
import { DoneBanner } from '@/features/today/done-banner';
import {
  DoneHero,
  EmptyHero,
  GoalHero,
  PassedHero,
} from '@/features/today/hero';
import { UntimedGoals } from '@/features/today/untimed';
import { WeekSide } from '@/features/today/week-side';
import { AddGoalForm } from '@/features/quicklog/goal-form';
import { MAX_WEEK_GOALS } from '@/features/week/domain';

export const metadata = { title: 'Today' };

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
      <CategoryOptions />
      {/* WI-149: work can be logged from the first day, before any routine exists. */}
      {v.firstRun && (
        <>
          <p className="mb-4 text-right">
            <PanelButton panel="log-work" className="link-button">
              Already worked today? Log what I did
            </PanelButton>
          </p>
          <SidePanel id="log-work" title="Log what I did" variant="modal">
            <LogWorkForm />
          </SidePanel>
        </>
      )}
      {v.firstRun ? (
        <FirstRunToday
          user={user}
          day={day}
          bounds={v.bounds}
          goals={v.goals}
          name={user.name}
        />
      ) : (
        <>
          <TodayHead v={v} />
          {isToday && <GoalPanel v={v} />}
          {v.generationError && (
            <p role="alert" className="form-message mb-5">
              This week could not be planned: {v.generationError}. Check your
              routines on Goal.
            </p>
          )}
          {/* Greeting, quotation and the one streak, then where the week stands (WI-152). */}
          {isToday && <HomeCard v={v} />}
          {isToday && <WeekLine v={v} />}
          {/* A goal just finished is acknowledged once, above what comes next. */}
          {v.banner && <DoneBanner banner={v.banner} />}
          {/* The top of Today is in one of four states (WI-152): a goal that is on or next,
              a goal whose time has passed, a goal with no time, or an empty day. Each has one
              primary action, and on a phone it is on the first screen. */}
          {hero?.kind === 'launcher' && live && (
            <div className="today-workspace">
              <Launcher
                state={live}
                blocks={v.blocks}
                rounds={v.rounds}
                zone={user.timezone}
                now={now}
              />
            </div>
          )}
          {hero?.kind === 'passed' && passed && (
            <PassedHero
              block={passed}
              goal={
                v.week.find(
                  (g) => g.kind === 'own' && g.id === passed.weekGoalId,
                ) ?? null
              }
              zone={user.timezone}
            />
          )}
          {hero?.kind === 'goal' && heroGoal && (
            <GoalHero goal={heroGoal} tomorrow={shiftDay(today, 1)} />
          )}
          {hero?.kind === 'empty' && (
            <EmptyHero
              weekOpen={weekOpen}
              rumi={!!aiConfig()}
              quietDay={quietDay}
            />
          )}
          {hero?.kind === 'done' && (
            <DoneHero
              done={v.goalsToday.done}
              planned={v.goalsToday.planned}
              weekOpen={weekOpen}
              quietDay={quietDay}
            />
          )}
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
          <div className={`today-workspace${isToday ? ' is-today' : ''}`}>
            <Agenda
              entries={v.entries}
              blocks={v.blocks}
              day={day}
              today={today}
              zone={user.timezone}
              now={now}
              goals={v.goals}
              launcherBlockId={v.launcherBlockId}
              targets={v.targets}
              hasRoutines={v.routines > 0}
              addForm={
                <AddGoalForm
                  day={day}
                  today={today}
                  room={v.week.filter((g) => g.listed).length < MAX_WEEK_GOALS}
                />
              }
              untimed={
                <UntimedGoals
                  goals={v.untimed}
                  day={day}
                  today={today}
                  heroGoalId={hero?.kind === 'goal' ? hero.goalId : null}
                />
              }
              untimedCount={v.untimed.length}
            />
            {isToday && <WeekSide v={v} />}
          </div>
          <DayPanels v={v} />
        </>
      )}
    </>
  );
}
