import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { applicationMove, label, nextRound, type AppLike } from './domain';
import { dayKey, hhmm, weekdayDate } from '@/lib/time';
import { HAIRLINE_ROW } from './classes';
import { MUTED, ui } from '@/components/ui/classes';
import { cn } from '@/lib/utils';

// The whole row is the link: the two lines, the side note and the chevron; grey when pointed
// at. A phone drops the side note.
const ROW_LINK =
  'grid grid-cols-[minmax(0,1fr)_auto_18px] items-center gap-x-3.5 gap-y-0.5 rounded-[10px] px-1 py-2.5 text-inherit no-underline hover:bg-subtle phone:grid-cols-[minmax(0,1fr)_18px]';

export type RowApp = AppLike & {
  company: string;
  role: string;
  lastActivityAt: Date;
};

/**
 * One application as two lines (WI-096): the company and the role, then the next move in
 * Today's words with its due context; the next interview's day at the right. The whole
 * row is the link. The stage shows only when rows are not grouped by stage.
 */
export function ApplicationRow({
  app,
  now,
  zone,
  showStage = false,
}: {
  app: RowApp;
  now: Date;
  zone: string;
  showStage?: boolean;
}) {
  const move = applicationMove(app, now, zone);
  const round = nextRound(app.rounds, now);
  const today = dayKey(now, zone);
  const when = round
    ? `${round.title} · ${dayKey(round.scheduledStart, zone) === today ? 'Today' : weekdayDate(dayKey(round.scheduledStart, zone))} ${hhmm(round.scheduledStart, zone)}`
    : null;
  const detail = move.detail;
  return (
    <li className={HAIRLINE_ROW} data-source="job">
      <Link className={ROW_LINK} href={`/jobs/${app.id}`} prefetch={false}>
        <span className="grid min-w-0 gap-0.5">
          <span className="text-[15px] [overflow-wrap:anywhere]">
            <b>{app.company}</b>
            <span className={MUTED}> · {app.role}</span>
          </span>
          <span className="text-[14px] text-ink-2">
            {/* A move that is due today or overdue reads in the danger ink. */}
            <span
              className={`font-semibold ${move.urgent ? 'text-danger' : 'text-ink'}`}
            >
              {move.title}
            </span>
            {detail && <span className={MUTED}> · {detail}</span>}
          </span>
        </span>
        <span
          className={ui(
            MUTED,
            'text-right text-[13px] whitespace-nowrap phone:hidden',
          )}
        >
          {showStage ? label(app.stage) : when}
        </span>
        <ChevronRight size={18} aria-hidden="true" className="text-meta" />
      </Link>
    </li>
  );
}
