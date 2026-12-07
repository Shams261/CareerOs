import { cn } from '@/lib/utils';
import type { Dot } from './domain';

const LETTER = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const WORD: Record<Dot, string> = {
  counted: 'done',
  bridged: 'brought back',
  none: 'no work',
  open: 'today, open',
  ahead: 'not counted',
};
const NAME = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

/**
 * The week as seven dots, Monday to Sunday (WI-150). Since WI-157 a day that did not count is
 * a neutral outline, never red: a counted day is filled, a bridged one tinted, today
 * dashed, and the days ahead faint. Each keeps its spoken label and shows it on hover.
 */
export function WeekDots({ week }: { week: { day: string; dot: Dot }[] }) {
  return (
    <ol
      className="m-0 flex list-none gap-1.5 p-0 phone:gap-1"
      aria-label="This week"
    >
      {week.map((d, i) => (
        <li
          key={d.day}
          aria-label={`${NAME[i]}: ${WORD[d.dot]}`}
          title={`${NAME[i]}: ${WORD[d.dot]}`}
          className={cn(
            'flex size-7 flex-none items-center justify-center rounded-pill border text-[0.72rem] font-semibold phone:size-6',
            d.dot === 'counted' && 'border-primary bg-primary text-surface',
            d.dot === 'bridged' &&
              'border-primary bg-primary-soft text-primary',
            d.dot === 'none' && 'border-meta text-ink-2',
            d.dot === 'open' && 'border-primary border-dashed text-ink',
            d.dot === 'ahead' && 'border-divider text-meta',
          )}
        >
          <span aria-hidden="true">{LETTER[i]}</span>
        </li>
      ))}
    </ol>
  );
}
