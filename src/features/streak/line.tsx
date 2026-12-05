import { cookies } from 'next/headers';
import Link from 'next/link';
import { Flame } from 'lucide-react';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { plural } from '@/lib/copy';
import { weekdayDate } from '@/lib/time';
import type { ScheduleUser } from '@/server/lock';
import { DAY_MINUTES, RESTART_AFTER_DAYS } from './domain';
import { streakFor } from './service';
import { WeekDots } from './dots';
import { BridgeForm } from './bridge-form';
import { restartAction, seenBrokeAction } from './actions';
import { BROKE_SEEN_COOKIE, RESTARTED_COOKIE } from './cookie';

/**
 * The one compact streak on Today (WI-152, ADR-036): the days in a row, the week as dots and
 * whether today counts. It sits inside Today's header card, so the page has one streak and the
 * layout's chip steps aside there. The saved points, the week's sessions and the bests are on
 * Progress. A run that ended yesterday is still said once, with the one way to bring it back.
 */
export async function StreakLine({
  user,
  now,
}: {
  user: ScheduleUser;
  now: Date;
}) {
  const s = await streakFor(user, now);
  const jar = await cookies();
  const seen = jar.get(BROKE_SEEN_COOKIE)?.value;
  const broke = s.broke && seen !== s.broke.day ? s.broke : null;
  // Restart was pressed after the last day that counted: the offer is done for this gap.
  const pressed = jar.get(RESTARTED_COOKIE)?.value;
  const restarted = !!pressed && !!s.lastCounted && pressed > s.lastCounted;
  const away =
    !restarted && s.idleDays !== null && s.idleDays >= RESTART_AFTER_DAYS;
  return (
    <div
      className="flex max-w-[24rem] flex-col gap-1.5 phone:max-w-none"
      aria-labelledby="streak-heading"
    >
      <div className="flex items-center gap-x-3 gap-y-2 phone:gap-x-2">
        <h2
          id="streak-heading"
          className="m-0 flex flex-none items-center gap-1.5 font-display text-[1.3rem] leading-none whitespace-nowrap phone:text-[1.1rem]"
        >
          <Flame
            size={18}
            aria-hidden="true"
            className={s.todayCounts ? 'text-primary' : 'text-meta'}
          />
          <Link href="/progress" prefetch={false} className="text-ink">
            {s.current ? `Day ${s.current}` : 'No streak yet'}
          </Link>
        </h2>
        <WeekDots week={s.week} />
      </div>
      {/* Whether today counts, and the rule in one line while it does not. */}
      <p className="m-0 text-[0.85rem] text-meta">
        {s.todayCounts
          ? 'Today counts'
          : `Do ${DAY_MINUTES} minutes or one goal today to ${s.current ? 'keep it' : 'start a streak'}`}
      </p>
      {away && (
        <div
          role="status"
          className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.9rem] text-ink-2"
        >
          <span>
            <b className="text-ink">{s.idleDays} days away.</b> Restart lets go
            of the old goals nobody decided, so today starts clean.
          </span>
          <ActionForm action={restartAction} label="Restart">
            <Button variant="link">Restart from today</Button>
          </ActionForm>
        </div>
      )}
      {broke && (
        <div
          role="status"
          className="flex flex-col gap-2 rounded-md border border-danger bg-danger-soft p-3"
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
    </div>
  );
}
