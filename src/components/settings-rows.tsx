import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { buttonClass } from '@/components/ui/button-class';
import { SECTION_HEADING } from '@/components/ui/classes';

/**
 * Settings as the owner asked for it on 2026-12-11 (WI-165): the rows of Practice. A group is a
 * small heading over one white card; a row is a name, one fact and one control. A switch or a
 * choice acts as soon as it is pressed and says nothing; what is typed opens in a panel and is
 * saved there. No row changes its height when its value changes.
 */
const GROUP = 'mt-7 scroll-mt-20 first:mt-0';
const GROUP_HEAD = 'mx-0.5 mb-2 flex items-baseline justify-between gap-3';
// The app's one section heading (WI-168, the final audit's UX-8).
const GROUP_TITLE = SECTION_HEADING;
const GROUP_FACT = 'text-[13px] text-meta';
// WI-170 (the owner's review): Settings has no one task, so no group is a poster card.
const CARD =
  'm-0 list-none rounded-lg border border-border bg-surface p-0 [box-shadow:var(--shadow-sm)]';
// Wide: name, fact, control in one line. Phone: the name over its fact, the control beside
// both; a control too wide for that (a choice of three) takes its own line under them.
const ROW =
  'grid min-h-[54px] grid-cols-[232px_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 border-t border-t-divider py-2 pr-3.5 pl-5 first:border-t-0 phone:min-h-[60px] phone:grid-cols-[minmax(0,1fr)_auto] phone:gap-x-3 phone:py-2.5 phone:pr-3 phone:pl-4';
const NAME = 'text-[15px] font-semibold text-ink';
const FACT =
  'min-w-0 text-[14.5px] leading-snug text-ink-2 phone:col-start-1 phone:row-start-2 phone:text-[14px] [&_a]:font-semibold [&_a]:text-primary [&_a]:underline [&_a]:underline-offset-[3px] [&_button[data-fact-link]]:inline [&_button[data-fact-link]]:min-h-0 [&_button[data-fact-link]]:cursor-pointer [&_button[data-fact-link]]:border-0 [&_button[data-fact-link]]:bg-transparent [&_button[data-fact-link]]:p-0 [&_button[data-fact-link]]:font-semibold [&_button[data-fact-link]]:text-primary [&_button[data-fact-link]]:underline [&_button[data-fact-link]]:underline-offset-[3px]';
// A choice's labels carry a form's margins by default; in a row they have none.
const CONTROL =
  'inline-flex items-center gap-2 justify-self-end [&_label]:m-0 phone:col-start-2 phone:row-span-2 phone:row-start-1 phone:self-center';
const CONTROL_BELOW =
  'phone:col-span-2 phone:col-start-1 phone:row-span-1 phone:row-start-3 phone:justify-self-start phone:pb-1';

/** One group of Settings: its heading, an optional fact beside it, and its card of rows. */
export function SettingsGroup({
  id,
  title,
  fact,
  children,
  after,
}: {
  id: string;
  title: string;
  /** One line beside the heading ("Kept for this browser"). */
  fact?: ReactNode;
  children: ReactNode;
  /** What stands under the card: a message, a list, the group's panels. */
  after?: ReactNode;
}) {
  return (
    <section id={id} className={GROUP} aria-labelledby={`${id}-heading`}>
      <div className={GROUP_HEAD}>
        <h2 id={`${id}-heading`} className={GROUP_TITLE}>
          {title}
        </h2>
        {fact && <span className={GROUP_FACT}>{fact}</span>}
      </div>
      <ul className={CARD}>{children}</ul>
      {after}
    </section>
  );
}

/** One setting: its name, its value now as one fact, and one control at the right. */
export function Row({
  name,
  fact,
  children,
  wide = false,
  className,
}: {
  name: string;
  fact?: ReactNode;
  /** The control: a switch, a choice, or one button (with ⋯ where a row has more). */
  children?: ReactNode;
  /** A control too wide to sit beside the name on a phone goes under it there. */
  wide?: boolean;
  className?: string;
}) {
  return (
    <li className={cn(ROW, className)} data-setting-row>
      <span className={NAME}>{name}</span>
      <span className={FACT}>{fact}</span>
      {children && (
        <span className={cn(CONTROL, wide && CONTROL_BELOW)}>{children}</span>
      )}
    </li>
  );
}

/** A row's one secondary button, at the size the rows use (a `PanelButton` takes the class). */
export const ROW_BTN = buttonClass({ variant: 'secondary', size: 'small' });
