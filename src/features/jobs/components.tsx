import { randomUUID } from 'node:crypto';
import Link from 'next/link';
import {
  CalendarClock,
  ChevronRight,
  CircleCheck,
  CircleHelp,
  Hourglass,
  Plus,
  type LucideIcon,
} from 'lucide-react';
import {
  companyInitial,
  followUpVersion,
  label,
  nextRound,
  shownStage,
  standing,
  type AppLike,
  type Move,
} from './domain';
import { dayKey, hhmm, shortDate, weekdayDate } from '@/lib/time';
import { shiftDay } from '@/lib/day';
import { NextActionBox } from './next-action';
import { buttonProps } from '@/components/ui/button-class';
import { cn } from '@/lib/utils';

/**
 * One application as a card (WI-161, the owner's review): the company's initial, its name, the
 * round or stage it is at as a tag, the role on its own line, then the next move with an icon
 * and when. The company's name is the link and the whole card answers to it; the move's one
 * button sits above that, each button the same width.
 */
const CARD =
  'relative grid grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-x-4 bg-surface px-4 py-2.5 hover:bg-surface-2 phone:grid-cols-[2.25rem_minmax(0,1fr)] phone:gap-x-3 phone:px-3';
/**
 * WI-170 (the owner's review: Jobs was twelve cards): the applications are rows of one light
 * card, a hairline between them. When the search hides every row, the card goes too.
 */
export const JOB_LIST =
  'm-0 list-none overflow-hidden rounded-lg border border-border bg-surface p-0 [box-shadow:var(--shadow-sm)] [&>li:not([hidden])~li]:border-t [&>li:not([hidden])~li]:border-divider [&:not(:has(>li:not([hidden])))]:hidden';
const TILE =
  'grid size-9 place-items-center self-center rounded-md bg-surface-2 font-display text-card-title font-semibold text-ink-2 ring-1 ring-border phone:size-9';
const NAME =
  "text-row font-semibold text-ink no-underline [overflow-wrap:anywhere] after:absolute after:inset-0 after:rounded-lg after:content-[''] focus-visible:outline-none focus-visible:after:[outline:2px_solid_var(--focus-ring)] focus-visible:after:[outline-offset:-3px]";
const ACTION =
  'relative z-[1] min-w-[8.5rem] justify-center phone:col-start-2 phone:mt-2 phone:min-h-11 phone:justify-self-start';
/**
 * WI-170 (the owner's review): a row's move is a quiet link, not a boxed button; the row's
 * words say what it is, the link where to do it.
 */
const ACTION_LINK =
  'relative z-[1] inline-flex min-h-11 items-center justify-end whitespace-nowrap phone:col-start-2 phone:justify-self-start';
/** Done on a step: a button that reads like the links beside it. */
const QUIET_BUTTON =
  '[&_[data-ui~=button]]:border-transparent [&_[data-ui~=button]]:bg-transparent [&_[data-ui~=button]]:text-primary [&_[data-ui~=button]]:underline [&_[data-ui~=button]]:underline-offset-4 [&_[data-ui~=button]:hover]:[box-shadow:none] [&_[data-ui~=button]:hover]:[transform:none] [&_[data-ui~=button]:hover]:bg-transparent [&_[data-ui~=button]]:justify-end phone:[&_[data-ui~=button]]:justify-start phone:[&_[data-ui~=button]]:px-0';

/** The tag beside the name: a round in teal, an offer in green, the rest quiet. */
export function StandingTag({
  text,
  className,
}: {
  text: string;
  /** On a tinted card the tag takes the surface, so it stands off the tint. */
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-pill px-2.5 py-0.5 text-[12.5px] font-semibold whitespace-nowrap',
        text === 'Offer'
          ? 'bg-success-soft text-success-text'
          : text.startsWith('Round') || text === 'Interviewing'
            ? 'bg-primary-soft text-primary'
            : 'bg-subtle text-ink-2',
        className,
      )}
    >
      {text}
    </span>
  );
}

const MOVE_ICON: Record<Move['kind'], LucideIcon> = {
  result: CircleHelp,
  prepare: CalendarClock,
  step: CircleCheck,
  offer: CircleCheck,
  wait: Hourglass,
  none: Plus,
  closed: ChevronRight,
};

export type RowApp = AppLike & {
  company: string;
  role: string;
  lastActivityAt: Date;
};

/**
 * What the move says on its card: an interview by its name and when ("System design · Fri 11
 * Dec, 11:00"), a step by its words and when it is due, and how late, apart, as a tag.
 */
function moveWords(
  app: RowApp,
  move: Move,
  now: Date,
  zone: string,
): { text: string; when: string | null; late: string | null } {
  const round = move.roundId
    ? app.rounds.find((r) => r.id === move.roundId)
    : undefined;
  const today = dayKey(now, zone);
  const day = (d: Date) => {
    const k = dayKey(d, zone);
    return k === today
      ? 'Today'
      : k === shiftDay(today, 1)
        ? 'Tomorrow'
        : weekdayDate(k);
  };
  if (round && move.kind === 'result')
    return {
      text: round.title,
      when: `ended ${day(round.scheduledStart)}`,
      late: null,
    };
  if (round)
    return {
      text: round.title,
      when: `${day(round.scheduledStart)}, ${hhmm(round.scheduledStart, zone)}`,
      late: null,
    };
  const late = /^Overdue by (\d+) days?$/.exec(move.detail);
  return {
    text: move.kind === 'none' ? 'No next step yet' : move.title,
    // "Due today" is the Today tag; a later date stays in words.
    when: late || move.detail === 'Due today' ? null : move.detail || null,
    late: late ? `${late[1]} day${late[1] === '1' ? '' : 's'} late` : null,
  };
}

/**
 * One open application on /jobs (WI-161): a card with its one button (How did it go?, Prepare,
 * Done, Set a step); the company's move has none, only the way in.
 */
export function MoveRow({
  app,
  move,
  now,
  zone,
}: {
  app: RowApp & { nextAction: string | null };
  move: Move;
  now: Date;
  zone: string;
}) {
  const href = `/jobs/${app.id}`;
  const tag = standing(app, move.roundId ?? nextRound(app.rounds, now)?.id);
  const words = moveWords(app, move, now, zone);
  const Icon = MOVE_ICON[move.kind];
  const small = buttonProps({ variant: 'link' }, ACTION_LINK);
  return (
    <li
      data-source="job"
      data-job-row={`${app.company} ${app.role}`.toLowerCase()}
    >
      <div className={CARD}>
        <span className={TILE} aria-hidden="true">
          {companyInitial(app.company)}
        </span>
        <div className="grid min-w-0 gap-0.5">
          <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <Link className={NAME} href={href} prefetch={false}>
              {app.company}
            </Link>
            <StandingTag text={tag} />
            {/* The role on the name's line (WI-170: two lines a row, not three). */}
            <span className="min-w-0 text-[14px] text-meta [overflow-wrap:anywhere]">
              {app.role}
            </span>
          </span>
          {/* The icon keeps its column; the words and their tags wrap beside it. */}
          <span className="mt-0.5 grid grid-cols-[15px_minmax(0,1fr)] items-start gap-x-2 text-[14px]">
            <Icon
              size={15}
              aria-hidden="true"
              className={cn(
                'mt-[3px]',
                // Red only for what is late; a result to give or a step due today is gold.
                words.late
                  ? 'text-danger'
                  : move.urgent
                    ? 'text-warning'
                    : 'text-meta',
              )}
            />
            <span className="[overflow-wrap:anywhere]">
              <span className="font-medium text-ink">{words.text}</span>
              {words.when && <span className="text-meta"> · {words.when}</span>}
              {words.late && (
                <span className="ml-2 inline-block rounded-pill bg-danger-soft px-2 py-px text-[12.5px] font-semibold text-danger">
                  {words.late}
                </span>
              )}
              {!words.late && move.urgent && move.kind !== 'result' && (
                <span className="ml-2 inline-block rounded-pill bg-warning-soft px-2 py-px text-[12.5px] font-semibold text-warning-text">
                  Today
                </span>
              )}
            </span>
          </span>
        </div>
        {move.kind === 'result' && (
          <Link
            {...small}
            href={`${href}#round-${move.roundId}`}
            prefetch={false}
          >
            How did it go?
          </Link>
        )}
        {move.kind === 'prepare' && (
          <Link
            {...small}
            href={`${href}#round-${move.roundId}`}
            prefetch={false}
          >
            Prepare
          </Link>
        )}
        {(move.kind === 'step' || move.kind === 'offer') && (
          <span
            className={cn(
              ACTION,
              QUIET_BUTTON,
              'inline-flex [&_[data-ui~=button]]:w-full [&_fieldset]:contents [&_form]:contents',
            )}
          >
            <NextActionBox
              id={app.id}
              requestId={randomUUID()}
              version={followUpVersion(app)}
              title={words.text}
              broadcast="applications"
              small
            />
          </span>
        )}
        {move.kind === 'none' && (
          <Link {...small} href={`${href}#next-step`} prefetch={false}>
            Set a step
          </Link>
        )}
        {(move.kind === 'wait' || move.kind === 'closed') && (
          <ChevronRight
            size={18}
            aria-hidden="true"
            className="text-meta phone:hidden"
          />
        )}
      </div>
    </li>
  );
}

/** One closed application (WI-161): the same card, quiet, with why it closed and when. */
export function ClosedRow({
  app,
  zone,
}: {
  app: RowApp & { stage: string };
  zone: string;
}) {
  return (
    <li
      data-source="job"
      data-job-row={`${app.company} ${app.role}`.toLowerCase()}
    >
      <div className={cn(CARD, 'bg-surface-2')}>
        <span className={TILE} aria-hidden="true">
          {companyInitial(app.company)}
        </span>
        <div className="grid min-w-0 gap-0.5">
          <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <Link className={NAME} href={`/jobs/${app.id}`} prefetch={false}>
              {app.company}
            </Link>
            <StandingTag text={shownStage(app.stage)} />
          </span>
          <span className="text-[14px] text-meta [overflow-wrap:anywhere]">
            {app.role}
          </span>
          <span className="mt-1 text-[14px] text-ink-2">
            {label(app.stage)} · {shortDate(dayKey(app.lastActivityAt, zone))}
          </span>
        </div>
        <ChevronRight
          size={18}
          aria-hidden="true"
          className="text-meta phone:hidden"
        />
      </div>
    </li>
  );
}
