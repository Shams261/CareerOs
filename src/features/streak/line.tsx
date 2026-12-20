import { cookies } from 'next/headers';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import type { ScheduleUser } from '@/server/lock';
import { RESTART_AFTER_DAYS } from './domain';
import { streakOrNull } from './service';
import { StreakBreak } from './break-card';
import { restartAction } from './actions';
import { BROKE_SEEN_COOKIE, RESTARTED_COOKIE } from './cookie';

/**
 * What Home still says about the streak (2026-12-05): the streak itself is the header's pill on
 * every page, so Home keeps only the two moments that need the owner: a week away (Restart) and
 * a run that ended yesterday, said once, with the one way to bring it back (ADR-035), in the
 * card Progress shows too (WI-157, `StreakBreak`). Nothing otherwise.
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
  const broke = s.broke && (s.asked || seen !== s.broke.day) ? s.broke : null;
  // Restart was pressed after the last day that counted: the offer is done for this gap.
  const pressed = jar.get(RESTARTED_COOKIE)?.value;
  const restarted = !!pressed && !!s.lastCounted && pressed > s.lastCounted;
  const away =
    !restarted && s.idleDays !== null && s.idleDays >= RESTART_AFTER_DAYS;
  // The bridge's card (WI-157) is the same as Progress's, and stays a day once used.
  if (!away && !broke && !s.bridgedYesterday) return null;
  return (
    <div className="mt-3 flex flex-col gap-2" aria-label="Your streak">
      {away && (
        <div
          role="status"
          className="flex flex-wrap items-center gap-x-3 gap-y-1 text-row-2 text-ink-2"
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
      <StreakBreak s={s} />
    </div>
  );
}
