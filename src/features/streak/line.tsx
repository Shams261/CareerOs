import { cookies } from 'next/headers';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { plural } from '@/lib/copy';
import { weekdayDate } from '@/lib/time';
import type { ScheduleUser } from '@/server/lock';
import { RESTART_AFTER_DAYS, bridgeQuestion, brokeFact } from './domain';
import { streakOrNull } from './service';
import { BridgeForm } from './bridge-form';
import { restartAction, seenBrokeAction } from './actions';
import { BROKE_SEEN_COOKIE, RESTARTED_COOKIE } from './cookie';

/**
 * What Home still says about the streak (2026-12-05): the streak itself is the header's pill on
 * every page, so Home keeps only the two moments that need the owner: a week away (Restart) and
 * a run that ended yesterday, said once, with the one way to bring it back (ADR-035). Nothing
 * otherwise.
 */
export async function StreakNotes({
  user,
  now,
}: {
  user: ScheduleUser;
  now: Date;
}) {
  const s = await streakOrNull(user, now);
  if (!s) return null;
  const jar = await cookies();
  const seen = jar.get(BROKE_SEEN_COOKIE)?.value;
  const broke = s.broke && seen !== s.broke.day ? s.broke : null;
  // Restart was pressed after the last day that counted: the offer is done for this gap.
  const pressed = jar.get(RESTARTED_COOKIE)?.value;
  const restarted = !!pressed && !!s.lastCounted && pressed > s.lastCounted;
  const away =
    !restarted && s.idleDays !== null && s.idleDays >= RESTART_AFTER_DAYS;
  if (!away && !broke) return null;
  return (
    <div className="mt-3 flex flex-col gap-2" aria-label="Your streak">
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
          {/* What the day held, from the records (WI-156): never "nothing" when there was. */}
          <p className="m-0 text-ink">
            <b>
              Your {plural(broke.was, 'day')} in a row ended on{' '}
              {weekdayDate(broke.day)}.
            </b>{' '}
            {s.points > 0
              ? s.todayCounts
                ? 'You have a saved point: say why and bring it back.'
                : 'Do today’s work, then one saved point brings it back. After today it is gone.'
              : `${brokeFact(broke.day, s.brokeMinutes)}. No point is saved, so it starts again from today.`}
          </p>
          <div className="flex flex-wrap items-end gap-3">
            {s.points > 0 && (
              <BridgeForm
                ready={s.canBridge}
                question={bridgeQuestion(broke.day, s.brokeMinutes)}
              />
            )}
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
