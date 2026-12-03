import { cookies } from 'next/headers';
import Link from 'next/link';
import { Flame } from 'lucide-react';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { plural } from '@/lib/copy';
import { weekdayDate } from '@/lib/time';
import type { ScheduleUser } from '@/server/lock';
import { DAY_MINUTES, MAX_POINTS, RESTART_AFTER_DAYS } from './domain';
import { streakFor } from './service';
import { WeekDots } from './dots';
import { BridgeForm } from './bridge-form';
import { restartAction, seenBrokeAction } from './actions';
import { BROKE_SEEN_COOKIE, RESTARTED_COOKIE } from './cookie';

/**
 * The streak on Today (WI-150, ADR-035): the days in a row, what today still needs, the week
 * as dots and the week's commitment. A run that ended yesterday is said once, plainly, with
 * the one way to bring it back.
 */
export async function StreakCard({
  user,
  now,
}: {
  user: ScheduleUser;
  now: Date;
}) {
  const s = await streakFor(user, now);
  const jar = await cookies();
  const seen = jar.get(BROKE_SEEN_COOKIE)?.value;
  // Restart was pressed today: its offer is done, though the day may not count yet (WI-151).
  const restarted = jar.get(RESTARTED_COOKIE)?.value === s.today;
  const broke = s.broke && seen !== s.broke.day ? s.broke : null;
  return (
    <section
      className="card mb-4 flex flex-col gap-3 p-4"
      aria-labelledby="streak-heading"
    >
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <h2
          id="streak-heading"
          className="m-0 flex items-center gap-2 font-display text-[1.35rem]"
        >
          <Flame
            size={20}
            aria-hidden="true"
            className={s.todayCounts ? 'text-primary' : 'text-meta'}
          />
          {s.current ? `Day ${s.current}` : 'No streak yet'}
        </h2>
        <WeekDots week={s.week} />
        <p className="m-0 ml-auto text-[0.9rem] text-ink-2 phone:ml-0">
          <Link href="/progress" prefetch={false} className="link">
            <b className="text-ink">
              {s.commitment.done} of {s.commitment.target}
            </b>{' '}
            sessions this week
          </Link>
          {' · '}
          {plural(s.points, 'point')} of {MAX_POINTS} saved
        </p>
      </div>
      <p className="m-0 text-[0.95rem] text-ink-2">
        {s.todayCounts
          ? 'Today counts.'
          : `Today is open: ${Math.min(s.todayMinutes, DAY_MINUTES)} of ${DAY_MINUTES} min, or log one problem or lesson.`}
      </p>
      {restarted && !s.todayCounts && (
        <p role="status" className="m-0 text-[0.95rem] text-ink-2">
          Restarted today. The old blocks are let go and the old reminders
          cleared.
        </p>
      )}
      {!restarted &&
        s.idleDays !== null &&
        s.idleDays >= RESTART_AFTER_DAYS && (
          <div
            role="status"
            className="flex flex-wrap items-center gap-3 rounded-md border border-border bg-surface-2 p-3"
          >
            <p className="m-0 min-w-0 flex-1 basis-64 text-ink">
              <b>{s.idleDays} days since the last day that counted.</b> Restart
              lets go of the old blocks nobody decided and clears the old
              reminders, so today starts clean. Nothing you recorded changes.
            </p>
            <ActionForm action={restartAction} label="Restart">
              <Button>Restart from today</Button>
            </ActionForm>
          </div>
        )}
      {broke && (
        <div
          role="status"
          className="flex flex-col gap-3 rounded-md border border-danger bg-danger-soft p-3"
        >
          <p className="m-0 text-ink">
            <b>
              Your {plural(broke.was, 'day')} in a row ended on{' '}
              {weekdayDate(broke.day)}.
            </b>{' '}
            Nothing was recorded that day.{' '}
            {s.points > 0
              ? s.todayCounts
                ? 'You have a saved point: say why and bring it back.'
                : 'Do today’s work, then one saved point brings it back. After today it is gone.'
              : 'No point is saved, so it starts again from today.'}
          </p>
          <div className="flex flex-wrap items-end gap-3">
            {s.points > 0 && <BridgeForm ready={s.canBridge} />}
            <ActionForm action={seenBrokeAction} label="Start again">
              <input type="hidden" name="day" value={broke.day} />
              <Button variant="link">Start again from today</Button>
            </ActionForm>
          </div>
        </div>
      )}
    </section>
  );
}
