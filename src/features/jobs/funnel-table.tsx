import { shortDate } from '@/lib/time';
import { FUNNEL_STEPS } from './funnel';
import { MUTED, ui } from '@/components/ui/classes';

// The funnel's cells: numbers at the right on one line, a hairline under each row; a phone
// tightens them.
const CELL =
  'px-2.5 py-2 text-right whitespace-nowrap phone:px-1 phone:py-[7px]';
const CELL_LINE = 'border-b border-b-divider';
// A row's own header reads as words, not as a column label.
const ROW_HEAD =
  'px-2.5 py-2 text-left text-[14px] tracking-normal whitespace-nowrap text-ink normal-case phone:px-1 phone:py-[7px] phone:text-[13px]';
// A column's label: small, in the secondary ink; the first one starts the row at the left.
const COLUMN_HEAD = `${CELL_LINE} px-2.5 py-2 text-[12px] font-semibold whitespace-nowrap text-ink-2 phone:px-1 phone:py-[7px] phone:text-[10px] phone:tracking-[0.02em]`;

/**
 * The job search's funnel (WI-056), on Progress since WI-161 (the owner's decision 1): for the
 * applications sent each week, how far each got; the weeks with nothing are left out.
 */
export function FunnelTable({
  weeks,
  all,
  thisMonday,
}: {
  weeks: { monday: string; counts: number[] }[];
  all: number[];
  thisMonday: string;
}) {
  const rows = weeks.filter(
    (w) => w.monday === thisMonday || w.counts.some((n) => n > 0),
  );
  return (
    <div
      className="overflow-x-auto"
      role="region"
      aria-label="Funnel table"
      tabIndex={0}
    >
      <table className="w-full border-collapse text-[14px] tabular-nums phone:text-[13px]">
        <caption className="sr-only">
          Applications by the week they were sent, and how far each got
        </caption>
        <thead>
          <tr>
            <th scope="col" className={`${COLUMN_HEAD} text-left`}>
              Week
            </th>
            {FUNNEL_STEPS.map((step) => (
              <th
                scope="col"
                key={step}
                className={`${COLUMN_HEAD} text-right`}
              >
                {step}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((w) => (
            <tr key={w.monday}>
              <th
                scope="row"
                className={`${ROW_HEAD} ${CELL_LINE} font-medium`}
              >
                {w.monday === thisMonday ? 'This week' : shortDate(w.monday)}
              </th>
              {w.counts.map((n, i) => (
                <td
                  key={FUNNEL_STEPS[i]}
                  className={ui(n ? '' : MUTED, CELL, CELL_LINE)}
                >
                  {n}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th
              scope="row"
              className={`${ROW_HEAD} [border-bottom:0] font-semibold`}
            >
              All time
            </th>
            {all.map((n, i) => (
              <td
                key={FUNNEL_STEPS[i]}
                className={`${CELL} [border-bottom:0] font-semibold`}
              >
                {n}
              </td>
            ))}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
