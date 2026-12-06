import type { ReactNode } from 'react';
import { formatMinutes } from '../domain';
import { JOB_FACTS, MUTED } from '@/components/ui/classes';

/** A list of label and time pairs, each on one line with the time at the end; the caller sets the room above. */
export const KINDS = 'mx-0 mb-0 grid gap-1';
export const KINDS_ROW = 'flex flex-wrap justify-between gap-3 text-[14px]';
/** The habit line under the week's facts. */
export const PATTERNS = 'mx-0 mt-3 mb-0 text-[14px] text-ink-2';
/** Reflect and Next week: the cards on the left, a rail of 340px beside them; one column below 1100px. */
export const WORKSPACE =
  "mt-0 grid-cols-[minmax(0,1fr)_340px] grid-rows-none [grid-template-areas:'main_rail'] max-[1100px]:grid-cols-[minmax(0,1fr)] max-[1100px]:[grid-template-areas:'main'_'rail']";
/** A rail card's heading and the line under it. */
export const RAIL_HEADING = 'mx-0 mt-0 mb-1.5 text-[18px]';
export const RAIL_LINE = 'mx-0 mt-0 mb-2.5 text-[14px] text-ink-2';
/** A step's closing buttons, at the end of its card. */
export const STEP_FOOT = 'mt-5 flex flex-wrap justify-end gap-2';

// Planned as an outline with the recorded time as a solid bar inside it.
const BAR_TRACK = 'relative mt-1 h-3.5 rounded-[4px] bg-subtle';
const BAR_PLANNED =
  'absolute top-0 left-0 h-3.5 rounded-[4px] border border-primary bg-transparent';
const BAR_ACTUAL = 'absolute top-[3px] left-0 h-2 rounded-[4px] bg-primary';

export function Bar({
  label,
  planned,
  actual,
  max,
}: {
  label: string;
  planned: number;
  actual: number;
  max: number;
}) {
  const pct = (n: number) => `${max ? Math.round((n / max) * 100) : 0}%`;
  return (
    <div className="mx-0 my-[0.6rem]">
      <div className="look:flex look:items-center look:justify-between flex-wrap gap-x-3 gap-y-1">
        <strong>{label}</strong>
        <span className={MUTED}>
          Planned {formatMinutes(planned)} · Actual {formatMinutes(actual)}
        </span>
      </div>
      <div className={BAR_TRACK} aria-hidden="true">
        <span className={BAR_PLANNED} style={{ width: pct(planned) }} />
        <span className={BAR_ACTUAL} style={{ width: pct(actual) }} />
      </div>
    </div>
  );
}
export const Fact = ({ label, value }: { label: string; value: ReactNode }) => (
  <div>
    <dt className={MUTED}>{label}</dt>
    <dd>{value}</dd>
  </div>
);
/** Facts with a zero value say nothing useful in a review; only the non-zero ones render. */
export const Facts = ({ items }: { items: [string, number][] }) => {
  const shown = items.filter(([, v]) => v > 0);
  return shown.length ? (
    <dl className={JOB_FACTS}>
      {shown.map(([k, v]) => (
        <Fact key={k} label={k} value={v} />
      ))}
    </dl>
  ) : (
    <p className={MUTED}>Nothing recorded.</p>
  );
};
