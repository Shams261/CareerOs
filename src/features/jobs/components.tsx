import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import {
  applicationMove,
  isOpen,
  label,
  nextRound,
  type AppLike,
} from './domain';
import { dayKey, hhmm, weekdayDate } from '@/lib/time';
import { HAIRLINE_ROW } from './classes';
import { MUTED } from '@/components/ui/classes';

// The whole row is the link: two lines and the chevron; grey when pointed at. The words take
// the room (WI-160, UX-4): no column beside them squeezes a long name or role.
const ROW_LINK =
  'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3.5 gap-y-0.5 rounded-[10px] px-1 py-2.5 text-inherit no-underline hover:bg-subtle';

export type RowApp = AppLike & {
  company: string;
  role: string;
  lastActivityAt: Date;
};

/**
 * One application as two lines (WI-096): the company and the role, then the next move in
 * Today's words with its due context. The whole row is the link. The next interview is named
 * once (WI-160): by the move when it is about it, else after it. The stage shows only when
 * rows are not grouped by stage and it is not already the move ("Closed · Rejected").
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
  const extra = [
    move.detail,
    round && move.roundId !== round.id
      ? `${round.title} ${dayKey(round.scheduledStart, zone) === today ? 'today' : weekdayDate(dayKey(round.scheduledStart, zone))} at ${hhmm(round.scheduledStart, zone)}`
      : null,
    showStage && isOpen(app.stage) ? label(app.stage) : null,
  ].filter(Boolean);
  return (
    <li className={HAIRLINE_ROW} data-source="job">
      <Link className={ROW_LINK} href={`/jobs/${app.id}`} prefetch={false}>
        <span className="grid min-w-0 gap-0.5">
          <span className="text-[15px] [overflow-wrap:anywhere]">
            <b>{app.company}</b>
            <span className={MUTED}> · {app.role}</span>
          </span>
          <span className="text-[14px] text-ink-2 [overflow-wrap:anywhere]">
            {/* A move that is due today or overdue reads in the danger ink. */}
            <span
              className={`font-semibold ${move.urgent ? 'text-danger' : 'text-ink'}`}
            >
              {move.title}
            </span>
            {extra.map((part) => (
              <span className={MUTED} key={part}>
                {' '}
                · {part}
              </span>
            ))}
          </span>
        </span>
        <ChevronRight size={18} aria-hidden="true" className="text-meta" />
      </Link>
    </li>
  );
}
