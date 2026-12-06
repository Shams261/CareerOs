import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { owner } from '@/server/db';
import { lookBack } from '@/features/look-back/service';
import {
  MomentCard,
  MonthCard,
  SEASON,
  SEASON_CARD,
  SEASON_SIDE,
  SeasonGrid,
} from '@/features/look-back/view';
import { buttonProps, linkProps } from '@/components/ui/button-class';
import {
  CARD,
  EYEBROW,
  MUTED,
  PAGE_HEAD,
  PAGE_HEAD_BUTTONS,
  ui,
} from '@/components/ui/classes';
import { cn } from '@/lib/utils';

export const metadata = { title: 'Look back' };

/**
 * Look Back (WI-034): the season so far from the owner's own records. Every square is a
 * small Day Print; moments are the real firsts; the month is facts. No score, no streak.
 */
export default async function LookBack() {
  const user = await owner();
  const data = await lookBack(user);
  return (
    <>
      <Link {...linkProps()} href="/review" prefetch={false}>
        <ArrowLeft size={14} aria-hidden="true" /> Weekly review
      </Link>
      <p className={ui(EYEBROW, 'mt-4')}>Look back</p>
      <div className={ui(PAGE_HEAD, PAGE_HEAD_BUTTONS)} data-ui="page-head">
        <h1>Your season so far</h1>
        {data && (
          <span className={ui(MUTED, 'text-[14px]')}>
            {data.grid.range} · every square is one day
          </span>
        )}
      </div>
      {!data ? (
        <section className={CARD} aria-labelledby="look-back-empty">
          <h2 id="look-back-empty">Nothing recorded yet</h2>
          <p>Your season starts with the first recorded session.</p>
          <Link {...buttonProps({})} href="/today" prefetch={false}>
            Open Today
          </Link>
        </section>
      ) : (
        <div className={SEASON}>
          <div className={SEASON_CARD}>
            <SeasonGrid weeks={data.grid.weeks} />
            <p className={ui(MUTED, 'm-0 text-[14px]')}>
              Open a square to see that day. A thin single ring is a rest day.
              {data.grid.clipped ? ' The last 26 weeks are shown.' : ''}
            </p>
          </div>
          <div className={SEASON_SIDE}>
            <MomentCard moments={data.moments} />
            <MonthCard month={data.month} />
          </div>
        </div>
      )}
    </>
  );
}
