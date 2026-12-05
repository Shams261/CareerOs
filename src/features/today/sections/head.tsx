import { Suspense } from 'react';
import { TodayHeader } from '../header';
import { AttentionBell, AttentionSkeleton } from '../attention';
import { AttentionBoundary } from '../attention-boundary';
import type { TodayView } from '../page-data';

/** Today's header: the day arrows, the date and the bell (WI-152). */
export function TodayHead({ v }: { v: TodayView }) {
  const { user, now, today, day, bounds, isToday } = v;
  return (
    <TodayHeader
      day={day}
      today={today}
      zone={user.timezone}
      bounds={bounds}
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
