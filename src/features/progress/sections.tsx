import Link from 'next/link';
import type { ReactNode } from 'react';
import { Suspense } from 'react';
import type { ScheduleUser } from '@/server/lock';
import type { AreaFlags } from '@/features/areas/domain';
import { QuietBoundary } from '@/components/quiet-boundary';
import { shortWeekLabel } from '@/features/review/labels';
import {
  MomentCard,
  SEASON,
  SEASON_CARD,
  SEASON_SIDE,
  SeasonGrid,
} from '@/features/look-back/view';
import { linkProps } from '@/components/ui/button-class';
import { CARD_FLAT, SECTION_HEAD } from '@/components/ui/classes';
import { progressHistory, progressSeason } from './page-data';

type Owner = ScheduleUser & AreaFlags;

/** What a section says when its read failed (WI-156, ARCH-4): one quiet line, nothing more. */
export const SECTION_FAILED = 'This part couldn’t load.';

/**
 * A section of Progress with its own read (WI-156, ARCH-4): it streams in on its own, and when
 * it fails it shows one quiet line while the streak and this week stay.
 */
export function ProgressSection({
  name,
  children,
}: {
  name: string;
  children: ReactNode;
}) {
  return (
    <QuietBoundary
      name={name}
      fallback={
        <p className="m-0 mb-5 text-[0.92rem] text-meta" role="status">
          {name}: {SECTION_FAILED}
        </p>
      }
    >
      <Suspense fallback={null}>{children}</Suspense>
    </QuietBoundary>
  );
}

/** Earlier weeks' counts as they were recorded (WI-152); carried ones say so (WI-156). */
export async function EarlierWeeks({ user, now }: { user: Owner; now: Date }) {
  const history = await progressHistory(user, now);
  if (!history.length) return null;
  return (
    <div>
      <h3 className="m-0 mb-1 text-[0.78rem] font-semibold tracking-wide text-meta uppercase">
        Earlier weeks
      </h3>
      <ul className="m-0 flex list-none flex-wrap gap-x-6 gap-y-1 p-0 text-[0.92rem] text-ink-2">
        {history.map((w) => (
          <li key={w.weekStart}>
            {shortWeekLabel(w.weekStart)}:{' '}
            <b className="text-ink">
              {w.done} of {w.total}
            </b>
            {w.carried ? ` · ${w.carried} carried` : ''}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The season and its moments (WI-034), read through the cached, area-aware `seasonFor`. */
export async function SeasonSection({ user, now }: { user: Owner; now: Date }) {
  const season = await progressSeason(user, now);
  if (!season) return null;
  return (
    <section className={CARD_FLAT} aria-labelledby="season-h">
      <div className={SECTION_HEAD} data-ui="section-head">
        <h2 id="season-h">Your season · {season.grid.range}</h2>
        <Link {...linkProps()} href="/review/look-back" prefetch={false}>
          Look back
        </Link>
      </div>
      <div className={SEASON}>
        <div className={SEASON_CARD}>
          <SeasonGrid weeks={season.grid.weeks} />
        </div>
        <div className={SEASON_SIDE}>
          <MomentCard moments={season.moments} />
        </div>
      </div>
    </section>
  );
}
