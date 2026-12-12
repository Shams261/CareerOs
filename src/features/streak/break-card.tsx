import { cookies } from 'next/headers';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { plural } from '@/lib/copy';
import { weekdayDate } from '@/lib/time';
import { bridgeQuestion, bridgeWaiting, brokeFact } from './domain';
import type { readStreak } from './service';
import { BridgeForm } from './bridge-form';
import { seenBrokeAction } from './actions';
import { BROKE_SEEN_COOKIE } from './cookie';

type Streak = Awaited<ReturnType<typeof readStreak>>;

/**
 * A neutral card with a warning rule on its left (WI-157, S): a fact to act on, not an alarm.
 * The app's one card radius (WI-168, UX-10).
 */
const CARD =
  'flex flex-col gap-3 rounded-lg border border-border border-l-4 border-l-warning bg-surface p-4 [box-shadow:var(--shadow-sm)]';

/**
 * The run that ended yesterday, and the one way to bring it back (ADR-035), the same on Home
 * and on Progress (WI-157): what the day held, the question, and Bring it back, disabled with
 * its reason until today counts; "Start again from today" puts it away for this gap. Once a
 * point brought it back, one line stays for the rest of the day. Bridges are append-only, so
 * there is no Undo.
 */
export async function StreakBreak({
  s,
  said = false,
  className,
}: {
  s: Streak;
  /** The page's heading already says the run ended: the card gives the day only. */
  said?: boolean;
  className?: string;
}) {
  if (s.bridgedYesterday)
    return (
      <p role="status" className={`${CARD} m-0 text-ink ${className ?? ''}`}>
        <span>
          <b>Brought back with 1 point</b> · Day {s.current}
        </span>
      </p>
    );
  const seen = (await cookies()).get(BROKE_SEEN_COOKIE)?.value;
  const broke = s.broke && seen !== s.broke.day ? s.broke : null;
  if (!broke) return null;
  return (
    <section
      className={`${CARD} ${className ?? ''}`}
      aria-label="The run that ended"
    >
      {/* What the day held, from the records (WI-156): never "nothing" when there was. */}
      <p className="m-0 text-ink" role="status">
        <b>
          {said
            ? `It ended on ${weekdayDate(broke.day)}.`
            : `Your ${plural(broke.was, 'day')} in a row ended on ${weekdayDate(broke.day)}.`}
        </b>{' '}
        {s.points > 0
          ? s.todayCounts
            ? 'One saved point brings it back today. After today it is gone.'
            : 'One saved point brings it back today, once today counts. After today it is gone.'
          : `${brokeFact(broke.day, s.brokeMinutes)}. No point is saved, so it starts again from today.`}
      </p>
      <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
        {s.points > 0 && (
          <BridgeForm
            question={bridgeQuestion(broke.day, s.brokeMinutes)}
            waiting={bridgeWaiting(s)}
          />
        )}
        <ActionForm action={seenBrokeAction} label="Start again">
          <input type="hidden" name="day" value={broke.day} />
          <Button variant="link" className="min-h-11">
            Start again from today
          </Button>
        </ActionForm>
      </div>
    </section>
  );
}
