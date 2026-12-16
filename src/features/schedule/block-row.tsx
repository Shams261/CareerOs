import type { ReactNode } from 'react';
import { Check, Circle, CircleDot, Pause } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Resolution } from './row';
import { PLAIN_LIST, ui } from '@/components/ui/classes';

/** The glyph beside a row's status word. */
function StatusIcon({ resolution }: { resolution: string }) {
  if (resolution === 'done') return <Check size={15} aria-hidden="true" />;
  if (resolution === 'paused') return <Pause size={12} aria-hidden="true" />;
  if (resolution === 'current' || resolution === 'in-progress')
    return <CircleDot size={12} aria-hidden="true" />;
  if (resolution === 'not-recorded' || resolution === 'needs-update')
    return <Circle size={12} aria-hidden="true" />;
  return null;
}

// Widths: Tailwind's `max-[861px]` means "below 861px", the old rules' "up to 860px";
// `max-[1100px]` likewise ends at 1099px. `phone:` is up to 700px.

// The row: time, dot, words and side on one grid line, a rule above, an edge for the tint.
const ROW = cn(
  'relative -mx-3 grid items-center rounded-r-[10px] border-t border-l-[3px] border-t-divider border-l-transparent',
  'first:[border-top:0] max-[861px]:items-start phone:-mx-1.5',
  'motion-safe:transition-[background-color,color,border-color] motion-safe:duration-[160ms] motion-safe:ease-[var(--motion-easing)]',
);
// The day's timeline: a wide time column and the dot; the title keeps room for its words
// beside a long status with two actions (WI-151). Narrow screens put the side under the words.
const ROW_TIMELINE = cn(
  'grid-cols-[92px_24px_minmax(9rem,1fr)_minmax(0,auto)] gap-x-[18px] gap-y-0 px-3 py-[18px]',
  'min-[861px]:max-[1100px]:grid-cols-[92px_24px_minmax(0,1fr)_minmax(0,42%)]',
  'max-[861px]:grid-cols-[48px_20px_minmax(0,1fr)] max-[861px]:gap-x-2.5 max-[861px]:gap-y-0.5 phone:px-1.5 phone:py-3',
);
// Compact (Home today, Goal): no dot, a short time, the meta beside the title.
const ROW_COMPACT =
  'grid-cols-[140px_minmax(9rem,1fr)_minmax(0,auto)] gap-x-3.5 gap-y-0 px-3 py-2.5 phone:grid-cols-[76px_minmax(0,1fr)]';
// On now or running: the tint (set by Home's workspace) and its edge.
const ROW_ACTIVE = 'border-l-primary bg-[var(--row-tint)]';

const TIME = 'text-ink-2 tabular-nums whitespace-nowrap max-[861px]:pt-0.5';
/** A start and end in a row's time column (WI-183): one line, two on a phone. */
export function TimeRange({ text }: { text: string }) {
  const [from, to] = text.split(' – ');
  if (!to) return <>{text}</>;
  return (
    <>
      <span className="phone:block">{from} –</span> {to}
    </>
  );
}
const TIME_TIMELINE = 'text-right text-[16px] max-[861px]:text-[13px]';
const TIME_COMPACT = 'text-left text-[14px]';

// The dot sits on the timeline's rule; compact rows have neither.
const DOT =
  'relative z-[1] size-3 justify-self-center rounded-[50%] border-2 border-border-strong bg-surface max-[861px]:mt-[5px]';

// Compact rows read as one line, "title · meta"; on a phone the meta goes under the title.
const BODY_COMPACT =
  'flex flex-wrap items-baseline gap-x-2 gap-y-0.5 phone:block';
// The icon's own colours are `:where()`, so a caller's utility on the row still wins.
const TITLE =
  'm-0 font-semibold [overflow-wrap:anywhere] [:where(&_[data-ui~=category-icon])]:mr-1.5 [:where(&_[data-ui~=category-icon])]:align-[-0.15em]';
const META = 'text-meta [overflow-wrap:anywhere]';
const META_COMPACT =
  "m-0 text-[13px] before:content-['·_'] empty:hidden phone:before:content-none";

// Status over actions with Details beside both; narrow screens start it under the words.
const SIDE = cn(
  "grid grid-cols-[auto_auto] items-center justify-items-end gap-x-2.5 gap-y-1 [grid-template-areas:'status_details'_'actions_details']",
  'min-[861px]:max-[1100px]:justify-self-end max-[861px]:grid-cols-[1fr_auto] max-[861px]:justify-items-start',
);
// A settled row has little to offer: its status, menu and Details share one line.
const SIDE_SETTLED =
  "min-[861px]:grid-cols-[auto_auto_auto] min-[861px]:[grid-template-areas:'status_actions_details']";
// Compact: one wrapping line at the row's end. On a phone (WI-168, UX-14) the time and the
// title are one line and the actions one line under both, from the row's start.
const SIDE_COMPACT =
  'flex flex-wrap justify-end gap-x-2 min-[701px]:max-[861px]:col-start-3 phone:col-span-2 phone:col-start-1 phone:mt-1 phone:items-center phone:justify-start phone:gap-x-2.5';

const STATUS =
  'relative inline-flex items-center gap-2 text-right text-[16px] font-medium text-ink-2 [grid-area:status] min-[861px]:max-[1100px]:whitespace-normal [:where(&_svg)]:shrink-0';
// The status word's colour, and its glyph's, by what the row is.
const STATUS_TONE: Record<string, string> = {
  done: '[:where(&_svg)]:text-success',
  current: 'text-primary',
  'in-progress': 'text-primary',
  'not-recorded': '[:where(&_svg)]:fill-warning [:where(&_svg)]:text-warning',
  'needs-update': '[:where(&_svg)]:fill-warning [:where(&_svg)]:text-warning',
  upcoming: 'hidden',
  'up-next': 'font-semibold text-primary',
  planned: 'text-meta',
};
// Eight specks leave the check once, each along its own angle (`--n`); still without motion.
const BURST = 'pointer-events-none absolute top-1/2 left-[7px] size-0';
const SPECK =
  'absolute -top-0.5 -left-0.5 size-1 rounded-[50%] bg-primary opacity-0 [transform:rotate(calc(var(--n)*45deg))_translateX(0)] motion-safe:animate-[done-burst_700ms_var(--motion-easing)_both]';

/**
 * A row's actions, for the caller's `side`. Forms dissolve into the line; the links and
 * buttons inside are restyled with `:where()`, so a utility on any of them still wins.
 */
export const ROW_ACTIONS = cn(
  'flex flex-wrap items-center justify-end gap-x-3.5 gap-y-1 [grid-area:actions] empty:hidden max-[861px]:justify-start phone:relative',
  '[:where(&_[data-ui~=actions])]:contents [:where(&_form)]:contents [:where(&_form>fieldset)]:contents',
  '[:where(&_[data-ui~=link-button])]:min-h-7 [:where(&_[data-ui~=link-button])]:text-[15px] [:where(&_[data-ui~=link-button])]:font-medium [:where(&_[data-ui~=link-button])]:text-ink-2 [:where(&_[data-ui~=link-button])]:no-underline',
  '[:where(&_[data-ui~=link-button]:hover)]:text-primary [:where(&_[data-ui~=link-button]:hover)]:underline',
  // A row's buttons keep the small look (WI-168, UX-7): one Done, 36px, the same on every row.
  '[:where(&_[data-ui~=button])]:text-[13px]',
  '[:where(&_[data-ui~=form-message])]:mx-0 [:where(&_[data-ui~=form-message])]:mt-0.5 [:where(&_[data-ui~=form-message])]:mb-0 [:where(&_[data-ui~=form-message])]:basis-full [:where(&_[data-ui~=form-message])]:text-right',
  '[:where(&_[data-ui~=form-success])]:mx-0 [:where(&_[data-ui~=form-success])]:mt-0.5 [:where(&_[data-ui~=form-success])]:mb-0 [:where(&_[data-ui~=form-success])]:basis-full [:where(&_[data-ui~=form-success])]:text-right',
);
/** The quiet chevron at a row's end that opens its details. */
export const ROW_DETAILS =
  'inline-flex min-h-8 min-w-8 items-center justify-center rounded-[8px] border-none bg-transparent bg-none p-1.5 text-meta [grid-area:details] hover:bg-subtle hover:text-primary';

/** A group's small heading with a rule to the edge ("Earlier", "Now", a stage on Jobs). */
export function groupLabel({
  now = false,
  compact = false,
}: { now?: boolean; compact?: boolean } = {}) {
  return cn(
    // The scale's label (WI-168, UX-4): 11.5px spaced capitals, on Jobs as on Home.
    "mx-0 mt-4 mb-0.5 flex items-center gap-3 text-label font-bold tracking-[0.1em] text-meta uppercase after:h-px after:flex-1 after:bg-border after:content-['']",
    compact && 'mt-3 mb-0',
    now && 'text-primary after:h-0.5 after:bg-primary',
  );
}

/** The list rows sit in. `rail` draws the day's timeline rule behind the dots. */
export function BlockRows({
  rail = false,
  className,
  children,
}: {
  rail?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <ol
      data-rows
      className={cn(
        ui(PLAIN_LIST, 'relative m-0'),
        rail &&
          "before:absolute before:top-0 before:bottom-0 before:left-[124px] before:w-0.5 before:bg-border before:content-[''] max-[861px]:before:left-[70px]",
        className,
      )}
    >
      {children}
    </ol>
  );
}

/**
 * The row skeleton Today and Plan share: `time | dot | title + meta | status + side`.
 * Today passes its actions, Details button and panel through `side` and `children`; Plan
 * passes a link. The resolution picks the dot, the tint and the status colour.
 */
export function BlockRowShell({
  id,
  hidden = false,
  compact = false,
  resolution,
  unresolved = false,
  justDone = false,
  justAdded = false,
  time,
  icon,
  title,
  meta,
  status,
  statusTone,
  side,
  children,
  quiet = false,
}: {
  id?: string;
  /** Kept mounted (its panel still opens) but not listed: Home shows this goal large above. */
  hidden?: boolean;
  /** The short row of Home today and Goal; without it, the day's timeline row. */
  compact?: boolean;
  /** An interview that is not on the schedule is a row too, with no status of its own. */
  resolution: Resolution | 'interview';
  unresolved?: boolean;
  /** Completed in the last minute or two: the check draws in once (WI-059). */
  justDone?: boolean;
  /** Added in the last minute or two: the row lands with a wash once (WI-071). */
  justAdded?: boolean;
  time: ReactNode;
  icon: ReactNode;
  title: ReactNode;
  meta: ReactNode;
  /** Left out, the row has no status at all (an interview off the schedule). */
  status?: string;
  /** Today's timeline names an upcoming row "Up next" or "Planned" (WI-065); Plan keeps it quiet. */
  statusTone?: 'up-next' | 'planned';
  side?: ReactNode;
  children?: ReactNode;
  /** Plan draws a block outside the owner's study and job kinds in meta ink (WI-141). */
  quiet?: boolean;
}) {
  const active = resolution === 'current' || resolution === 'in-progress';
  const closed = resolution === 'done' || resolution === 'skipped';
  const open = resolution === 'not-recorded' || resolution === 'needs-update';
  return (
    <li
      id={id}
      hidden={hidden}
      data-row
      data-state={resolution}
      data-unresolved={unresolved || undefined}
      className={cn(
        ROW,
        compact ? ROW_COMPACT : ROW_TIMELINE,
        active && ROW_ACTIVE,
        justAdded &&
          'motion-safe:animate-[row-land_1.2s_var(--motion-easing)_both]',
        quiet && 'text-meta [&_[data-ui~=category-icon]]:text-meta',
      )}
    >
      <span
        data-part="time"
        className={cn(TIME, compact ? TIME_COMPACT : TIME_TIMELINE)}
      >
        {time}
      </span>
      <span
        data-part="dot"
        className={cn(
          DOT,
          (closed || open) && 'bg-border-strong',
          active && 'border-primary bg-primary',
          compact && 'hidden',
        )}
        aria-hidden="true"
      />
      <div data-part="body" className={cn('min-w-0', compact && BODY_COMPACT)}>
        <h3
          data-part="title"
          className={cn(
            TITLE,
            // A compact row's title is the scale's row title (WI-168): 15px.
            compact ? 'text-row' : 'text-[19px]',
            active
              ? '[:where(&_[data-ui~=category-icon])]:text-primary'
              : '[:where(&_[data-ui~=category-icon])]:text-ink-2',
            closed && 'text-ink-2',
            // Done reads as done at a glance, struck through (WI-178, the owner's ask).
            resolution === 'done' &&
              'text-ink-2 line-through decoration-success decoration-[1.5px]',
            resolution === 'cancelled' && 'text-meta line-through',
            quiet && 'font-normal text-meta',
          )}
        >
          {icon}
          {title}
        </h3>
        <p
          data-part="meta"
          className={cn(
            META,
            compact ? META_COMPACT : 'mx-0 mt-[3px] mb-0 text-[16px]',
          )}
        >
          {meta}
        </p>
      </div>
      <div
        data-part="side"
        className={cn(
          SIDE,
          (closed || resolution === 'cancelled') && SIDE_SETTLED,
          compact ? SIDE_COMPACT : 'max-[861px]:col-start-3',
        )}
      >
        {status !== undefined && (
          <span
            data-part="status"
            className={cn(
              STATUS,
              STATUS_TONE[statusTone ?? resolution],
              // A status with no words is a lone dot on a phone's line of actions (UX-14).
              compact && !status && 'phone:hidden',
              justDone &&
                'motion-safe:[:where(&_svg)]:animate-[silsila-pop_600ms_var(--motion-easing)_both]',
            )}
          >
            {justDone && (
              <span className={BURST} aria-hidden="true">
                {Array.from({ length: 8 }, (_, i) => (
                  <i
                    key={i}
                    className={SPECK}
                    style={{ '--n': i } as React.CSSProperties}
                  />
                ))}
              </span>
            )}
            <StatusIcon resolution={resolution} />
            {status}
          </span>
        )}
        {side}
      </div>
      {children}
    </li>
  );
}
