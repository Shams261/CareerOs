import { cookies } from 'next/headers';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { plural } from '@/lib/copy';
import { weekdayDate } from '@/lib/time';
import { MAX_POINTS, bridgeQuestion, bridgeWaiting, brokeFact } from './domain';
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
 * and on Progress (WI-157). Since WI-184 it has three states: the question with Bring it back,
 * pressable at once; the run held with a point, waiting for today to count; and, once it has,
 * one line for the rest of the day. "Let it go" puts the card away on Home for this gap;
 * Progress (`always`) keeps the way back all day. Bridges are append-only, so there is no Undo.
 */
export async function StreakBreak({
  s,
  said = false,
  always = false,
  practice = false,
  className,
}: {
  s: Streak;
  /** The page's heading already says the run ended: the card gives the day only. */
  said?: boolean;
  /** Shown even after "Let it go" (Progress): the way back stays till the day ends. */
  always?: boolean;
  /** Practice is on: what counts a day names a problem or a lesson too. */
  practice?: boolean;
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
  if (!s.broke) return null;
  // Asked for: nothing more to press, only today's work to do.
  if (s.asked)
    return (
      <p role="status" className={`${CARD} m-0 text-ink ${className ?? ''}`}>
        <span>
          <b>
            Your {plural(s.broke.was, 'day')} in a row are held with 1 point.
          </b>{' '}
          They come back once today counts: {bridgeWaiting(s, practice)}.
        </span>
      </p>
    );
  const seen = (await cookies()).get(BROKE_SEEN_COOKIE)?.value;
  const can = s.pointsAtGap > 0;
  // Progress keeps the way back all day; with no point saved there is none to keep.
  const broke = (always && can) || seen !== s.broke.day ? s.broke : null;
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
        {can
          ? `One saved point brings it back, today only (${s.pointsAtGap} of ${MAX_POINTS} saved).${
              s.todayCounts ? '' : ' It holds once today counts.'
            }`
          : `${brokeFact(broke.day, s.brokeMinutes)}. No point is saved, so it starts again from today.`}
      </p>
      {can && (
        <BridgeForm question={bridgeQuestion(broke.day, s.brokeMinutes)} />
      )}
      {!(always && can) && (
        <ActionForm action={seenBrokeAction} label="Let the run go">
          <input type="hidden" name="day" value={broke.day} />
          <Button variant="link" className="min-h-9">
            {can ? 'Let it go and start again' : 'Start again from today'}
          </Button>
        </ActionForm>
      )}
    </section>
  );
}
