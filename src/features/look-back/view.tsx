import Link from 'next/link';
import { PanelButton, SidePanel } from '@/components/side-panel';
import { shortDate } from '@/lib/time';
import type { Cell, Moment, monthFacts } from './domain';
import { PRINT } from '@/features/day-print/domain';
import { cn } from '@/lib/utils';
import { buttonProps } from '@/components/ui/button-class';
import { EYEBROW, MUTED, PLAIN_LIST, ui } from '@/components/ui/classes';

// Widths: Tailwind's `max-[1101px]` means "below 1101px", the old rule's "up to 1100px".
/** The season beside its moments; one column below 1101px. */
export const SEASON =
  'grid grid-cols-[minmax(0,1fr)_minmax(260px,340px)] items-start gap-5 max-[1101px]:grid-cols-[minmax(0,1fr)]';
/** The card the season's grid sits in. */
export const SEASON_CARD =
  'grid gap-2.5 rounded-lg border-2 border-outline bg-surface p-3.5 [box-shadow:var(--shadow-poster-sm)]';
/** The moment and the month, one under the other. */
export const SEASON_SIDE = 'grid gap-4';

// A day is a square of print paper, the same in both themes; today is outlined and a day
// still to come is faint.
const DAY = 'aspect-square rounded-[10px] p-0';
const DAY_LINK =
  'block rounded-[10px] focus-visible:[outline:2px_solid_var(--focus)] focus-visible:outline-offset-2';
// The latest moment is the one dark card of the page; the month is a plain one.
const SIDE_CARD = 'grid gap-2 rounded-lg px-5 py-[18px]';

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

function DayCell({ cell }: { cell: Cell }) {
  const art = (
    <svg
      viewBox="0 0 100 100"
      aria-hidden="true"
      className="block h-auto w-full"
    >
      {cell.rings.length
        ? cell.rings.map((r, i) => (
            <circle
              key={i}
              cx={r.cx}
              cy={r.cy}
              r={r.r}
              fill="none"
              stroke={r.colour}
              strokeWidth={r.w}
            />
          ))
        : cell.rested && (
            <circle
              cx="50"
              cy="50"
              r="17"
              fill="none"
              stroke="#BEB7AA"
              strokeWidth="1.6"
            />
          )}
    </svg>
  );
  const cls = cn(
    DAY,
    cell.isToday && '[box-shadow:inset_0_0_0_2px_var(--primary)]',
    cell.future && 'opacity-[0.45]',
  );
  const paper = { background: PRINT.paper };
  if (cell.future)
    return (
      <td className={cls} style={paper} aria-label={cell.label}>
        {art}
      </td>
    );
  return (
    <td className={cls} style={paper}>
      <Link
        className={DAY_LINK}
        href={`/today?date=${cell.day}`}
        aria-label={cell.label}
        prefetch={false}
      >
        {art}
      </Link>
    </td>
  );
}

/** The season as weeks of small day prints; each past day opens on Today. */
export function SeasonGrid({ weeks }: { weeks: Cell[][] }) {
  return (
    <table className="w-full table-fixed border-separate border-spacing-[6px]">
      <caption className="sr-only">Your season, one square per day</caption>
      <thead>
        <tr>
          {WEEKDAYS.map((d, i) => (
            <th
              key={i}
              scope="col"
              className="text-[12px] font-semibold text-meta"
            >
              {d}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {weeks.map((week) => (
          <tr key={week[0].day}>
            {week.map((cell) => (
              <DayCell key={cell.day} cell={cell} />
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** The latest moment, with every moment one click away. */
export function MomentCard({ moments }: { moments: Moment[] }) {
  const latest = moments[0];
  if (!latest) return null;
  return (
    <section
      className={`${SIDE_CARD} bg-ink text-surface`}
      aria-labelledby="moment-latest"
    >
      <p className={ui(EYEBROW, 'm-0 text-inherit opacity-70')}>
        Moment · {shortDate(latest.day)}
      </p>
      <h2 id="moment-latest" className="m-0">
        {latest.title}
      </h2>
      <p className="m-0">{latest.line}</p>
      {moments.length > 1 && (
        <PanelButton
          panel="moments"
          {...buttonProps(
            { variant: 'secondary', size: 'small' },
            'justify-self-start',
          )}
        >
          All moments · {moments.length}
        </PanelButton>
      )}
      <SidePanel id="moments" title={`Moments · ${moments.length}`}>
        <ol className={PLAIN_LIST}>
          {moments.map((m) => (
            <li
              key={m.key}
              className="grid gap-0.5 border-t border-t-divider px-0 py-2.5"
            >
              <p className={ui(EYEBROW, 'm-0')}>{shortDate(m.day)}</p>
              <p className="m-0 font-semibold">{m.title}</p>
              <p className={ui(MUTED, 'm-0')}>{m.line}</p>
            </li>
          ))}
        </ol>
      </SidePanel>
    </section>
  );
}

export function MonthCard({ month }: { month: ReturnType<typeof monthFacts> }) {
  return (
    <section
      className={`${SIDE_CARD} border-2 border-outline bg-surface [box-shadow:var(--shadow-poster-sm)]`}
      aria-labelledby="month-heading"
    >
      <p className={ui(EYEBROW, 'm-0')}>{month.month} so far</p>
      <h2 id="month-heading" className="m-0">
        {month.headline}
      </h2>
      {month.lines.length > 0 && (
        <ul className="m-0 list-disc pl-[18px]">
          {month.lines.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
