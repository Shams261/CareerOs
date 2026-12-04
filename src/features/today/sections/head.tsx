import { Suspense } from 'react';
import { TodayHeader } from '../header';
import { PanelButton } from '../panels';
import { AttentionBell, AttentionSkeleton } from '../attention';
import { AttentionBoundary } from '../attention-boundary';
import type { TodayView } from '../page-data';

/** Today's header: the title row with the bell and More (WI-152). */
export function TodayHead({ v }: { v: TodayView }) {
  const {
    user,
    now,
    today,
    day,
    bounds,
    isToday,
    summary,
    running,
    notes,
    reviewed,
    closing,
    plan,
    nearestGoal,
  } = v;
  return (
    <TodayHeader
      day={day}
      today={today}
      zone={user.timezone}
      bounds={bounds}
      summary={summary}
      running={!!running}
      renderedAt={now.toISOString()}
      noteCount={notes.length}
      reviewed={day > today ? null : reviewed}
      closing={closing}
      rested={!!plan?.restAt}
      goalAction={
        isToday ? (
          <PanelButton panel="goal" className="link-button today-util">
            {nearestGoal ? 'Edit target' : 'Set a target'}
          </PanelButton>
        ) : null
      }
      bell={
        isToday ? (
          <AttentionBoundary>
            <Suspense fallback={<AttentionSkeleton />}>
              <AttentionBell
                user={user}
                now={now}
                interviews={v.rounds}
                blocks={v.blocks}
              />
            </Suspense>
          </AttentionBoundary>
        ) : null
      }
    />
  );
}
