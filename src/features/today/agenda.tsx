import { DoneAt } from '@/features/execution/adjust-time';
import { randomUUID } from 'node:crypto';
import Link from 'next/link';
import { FinishGoal } from '@/features/quicklog/goal-controls';
import { ArrowRight, Briefcase, Check, ChevronRight } from 'lucide-react';
import { formatInTimeZone } from 'date-fns-tz';
import { Disclosure } from '@/components/disclosure';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { deleteBlockAction } from '@/features/deletes/actions';
import { executionAction } from '@/features/schedule/actions';
import { ConfirmDelete } from '@/components/confirm-delete';
import { FeedbackOutlet } from '@/components/feedback-outlet';
import { CategoryIcon } from '@/components/category-icon';
import { ResourceLink } from '@/components/resource-link';
import {
  BlockForm,
  ExecutionControls,
  ManualSessionForm,
} from '@/features/schedule/forms';
import {
  BlockRowShell,
  BlockRows,
  TimeRange,
  ROW_ACTIONS,
  ROW_DETAILS,
  groupLabel,
} from '@/features/schedule/block-row';
import { rowMeta } from '@/features/schedule/row';
import { categoryGroup } from '@/lib/categories';
import { cn } from '@/lib/utils';
import { clockRange, clockTime, dayKey, minutes } from '@/lib/time';
import { doneRefused, workedMs } from '@/features/week/domain';
import type { ReactNode } from 'react';
import type { ActualSession, TimeBlock } from '@/generated/prisma/client';
import {
  blockResolution,
  blockTitle,
  earlierFold,
  formatDuration,
  groupAgenda,
  resolutionText,
  type AgendaEntry,
  type RoundLike,
} from './domain';
import { EarlierFold } from './earlier-fold';
import { PanelButton, SidePanel } from './panels';
import { DetailTabs } from './detail-tabs';
import { buttonProps, linkProps } from '@/components/ui/button-class';
import {
  CARD_TITLE,
  CATEGORY_ICON,
  EMPTY,
  MUTED,
  PLAIN_LIST,
  ui,
} from '@/components/ui/classes';

type Block = TimeBlock & { sessions: ActualSession[] };
type Props = {
  /** Done times whose goal stays done (WI-156): their row offers no Not done. */
  keepDone?: ReadonlySet<string>;
  /** Counted goals with units left, by the id of their time today: the row keeps "+1 done". */
  counted?: Record<
    string,
    { goalId: string; title: string; left: number; unit: string | null }
  >;
  entries: AgendaEntry[];
  blocks: Block[];
  day: string;
  today: string;
  zone: string;
  now: Date;
  goals: { id: string; title: string }[];
  /** The kinds Edit offers as chips (WI-153): the owner's own first. */
  kinds?: string[];
  /** The block the launcher already offers Start or Stop for. */
  launcherBlockId: string | null;
  /** Whether the owner has routines; the empty day then points at the plan, not at setup. */
  hasRoutines?: boolean;
  /** The problem or lesson a block was scheduled for, by block id (WI-147). */
  targets?: Record<string, { href: string; label: string; title: string }>;
  /** The "Add a goal" form for this day (WI-152). */
  addForm: ReactNode;
  /** The day's goals that have no time, above the timed ones (WI-152). */
  untimed?: ReactNode;
  /** How many goals the day has without a time: the heading counts them too. */
  untimedCount?: number;
  /** The goal that is on or next, as the list's first, large row (Home, 2026-12-04). */
  top?: ReactNode;
  /** The block that row is about: its own row in the list is not shown a second time. */
  heroBlockId?: string | null;
  /** The day's count beside the heading ("1 of 4 done"). */
  count?: string | null;
  /** The way into the day's review, beside the count ("See my day"). */
  review?: ReactNode;
  /** The bar at the foot: Add a goal, Log what I did, the day's review. */
  footer?: ReactNode;
};

/** How long after Complete a row still draws its check in (WI-059). */
const JUST_DONE_MS = 90_000;
const sessionLength = (n: number, ended: boolean) =>
  ended && n < 1 ? 'under a minute' : formatDuration(n);
const origin = (b: TimeBlock) =>
  b.routineKey
    ? b.isOverride
      ? 'Changed for this day'
      : 'Routine'
    : 'Added for this day';

/** The day as an open list with a timeline rail: Earlier / Now / Later, cancelled apart. */
export function Agenda(props: Props) {
  const { entries, day, today, now } = props;
  const isToday = day === today;
  const groups = groupAgenda(entries, now, isToday);
  // The settled rows fold into one line (WI-077), last in the card since WI-183 (the owner's
  // ask: what is finished goes under what is still to come); rows that still need a decision
  // stay above, as "Still open".
  const earlier = isToday
    ? earlierFold(groups.earlier, now)
    : { open: groups.earlier, folded: [], label: '' };
  const sections: [string, AgendaEntry[]][] = isToday
    ? [
        ['Still open', earlier.open],
        ['Now', groups.now],
        ['Later', groups.later],
      ]
    : [['', groups.later]];
  const rows = (list: AgendaEntry[]) =>
    list.map((entry) =>
      entry.kind === 'block' ? (
        <BlockRow key={entry.key} entry={entry} {...props} />
      ) : (
        <RoundRow
          key={entry.key}
          round={entry.round}
          zone={props.zone}
          compact={isToday}
        />
      ),
    );
  // A group whose only row is the one shown large at the top has nothing left to list.
  const shown = (list: AgendaEntry[]) =>
    list.filter(
      (e) => !(e.kind === 'block' && e.block.id === props.heroBlockId),
    ).length;
  return (
    <section
      // The app's card (WI-168, UX-10): its radius and its shadow.
      className="min-w-0 overflow-hidden rounded-lg border border-border bg-surface [box-shadow:var(--shadow-sm)] [grid-area:agenda]"
      aria-labelledby="agenda-heading"
    >
      {/* One card is the whole day (2026-12-04): the heading with its count, the goal that is
          on or next as the first, large row, the other goals, and one bar of actions. */}
      <div className="flex items-baseline justify-between gap-3 px-5 pt-5 pb-4 phone:px-4 phone:pt-4 phone:pb-3">
        <h2
          id="agenda-heading"
          className={cn('m-0 whitespace-nowrap', CARD_TITLE)}
        >
          {isToday ? "Today's goals" : "This day's goals"}
        </h2>
        <span className="flex items-baseline gap-2 text-row-2 whitespace-nowrap text-meta tabular-nums phone:gap-1.5">
          {props.count}
          {props.count && props.review && <span aria-hidden="true">·</span>}
          {props.review}
        </span>
      </div>
      <SidePanel id="add-block" title="Add a goal" variant="modal">
        <p className="m-0 mb-3 text-ink-2">Something you still have to do.</p>
        {props.addForm}
      </SidePanel>
      {/* WI-170: the trail's stop for the goal that is on now leads here (its row is hidden). */}
      <div id="day-top" tabIndex={-1} className="outline-none">
        {props.top}
      </div>
      {/* On a phone the round Rumi button sits over the card's right edge (WI-167, T1-14): while
          it is in the right corner, the rows keep its width free, so it covers no Done. */}
      <div className="px-3 pb-1 empty:hidden phone:[[data-ui~=shell]:has([data-rumi=button][data-side=right])_&]:pr-[60px]">
        {/* Keyed by the day: an answer given on one day is not shown on another. */}
        <FeedbackOutlet key={day} channel="blocks" className="mx-2 mt-3" />
        <div className="px-2">{props.untimed}</div>
        {!entries.length && !props.untimedCount && !isToday && (
          <p className={ui(EMPTY, 'mx-2 my-3')}>
            {day < today
              ? 'Nothing was planned for this day.'
              : 'Nothing planned yet.'}{' '}
            <Link {...linkProps()} href="/calendar" prefetch={false}>
              {props.hasRoutines
                ? 'Open the week on Goal'
                : 'Set up routines on Goal'}{' '}
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </p>
        )}
        <ol data-part="list" className={ui(PLAIN_LIST, 'm-0')}>
          {sections.map(([label, list]) =>
            list.length ? (
              <li key={label || 'open'} hidden={!shown(list)}>
                {label && (
                  <p
                    data-part="label"
                    className={cn(
                      groupLabel({ now: label === 'Now', compact: isToday }),
                      'px-2',
                    )}
                  >
                    {label}
                  </p>
                )}
                <BlockRows rail={!isToday}>{rows(list)}</BlockRows>
              </li>
            ) : null,
          )}
        </ol>
        {earlier.folded.length > 0 && (
          <div className="mt-2 border-t border-divider px-2 pt-1">
            <EarlierFold label={earlier.label}>
              <BlockRows>{rows(earlier.folded)}</BlockRows>
            </EarlierFold>
          </div>
        )}
        {groups.cancelled.length > 0 && (
          <Disclosure
            variant="link"
            label={`Cancelled · ${groups.cancelled.length}`}
            className="mx-2 mt-3.5"
          >
            <BlockRows>
              {groups.cancelled.map((entry) =>
                entry.kind === 'block' ? (
                  <BlockRow key={entry.key} entry={entry} {...props} />
                ) : null,
              )}
            </BlockRows>
          </Disclosure>
        )}
      </div>
      {props.footer}
    </section>
  );
}

function RoundRow({
  round,
  zone,
  compact,
}: {
  round: RoundLike;
  zone: string;
  compact: boolean;
}) {
  return (
    <BlockRowShell
      compact={compact}
      resolution="interview"
      time={
        <TimeRange
          text={
            round.scheduledEnd
              ? clockRange(round.scheduledStart, round.scheduledEnd, zone)
              : clockTime(round.scheduledStart, zone)
          }
        />
      }
      icon={
        <Briefcase
          size={16}
          aria-hidden="true"
          className={CATEGORY_ICON}
          data-ui="category-icon"
        />
      }
      title={
        <>
          {round.company} — {round.title}
        </>
      }
      meta={<>Interview · not on your schedule</>}
      side={
        <div data-part="actions" className={ROW_ACTIONS}>
          <Link
            {...buttonProps({ variant: 'link' })}
            href={`/jobs/${round.applicationId}#round-${round.id}`}
            prefetch={false}
          >
            Open prep{round.openPrep ? ` (${round.openPrep} open)` : ''}
          </Link>
          {round.meetingUrl && (
            <ResourceLink url={round.meetingUrl}>Meeting link</ResourceLink>
          )}
        </div>
      }
    />
  );
}

function BlockRow({
  entry,
  blocks,
  day,
  today,
  zone,
  now,
  goals,
  launcherBlockId,
  targets,
  ...props
}: Props & { entry: Extract<AgendaEntry, { kind: 'block' }> }) {
  const target = targets?.[entry.block.id] ?? null;
  const block = blocks.find((b) => b.id === entry.block.id)!;
  const round = entry.round;
  const resolution = blockResolution(entry.block, now);
  const unresolved =
    resolution === 'not-recorded' || resolution === 'needs-update';
  const panelId = `block:${block.id}`;
  // The launcher's block is the one Up next on Today's timeline (WI-065).
  const upNext =
    launcherBlockId === block.id &&
    (resolution === 'upcoming' || resolution === 'current');
  // A done goal says nothing under it on Home (WI-178): its status and struck title say it.
  const meta = resolution === 'done' ? '' : rowMeta(block, round, now, zone);
  // Done by the one rule (WI-180, WI-182): on its day; started, once its timer ends; never
  // started, once its time is over.
  const doneLocked =
    !round &&
    !!doneRefused(
      {
        day,
        start: block.plannedStart,
        end: block.plannedEnd,
        workedMs: workedMs(block.sessions, now),
      },
      now,
      zone,
    );
  const title = blockTitle(block, round);
  const recorded = block.sessions.reduce(
    (n, s) => n + minutes(s.startedAt, s.endedAt ?? now),
    0,
  );
  const allEnded = block.sessions.every((s) => s.endedAt);
  // What the sessions kept (intention, learned), once each; the sounds stay in the record.
  const notes = [
    ...new Set(
      block.sessions.flatMap((s) =>
        (s.notes ?? '')
          .split('\n')
          .map((l) => l.trim())
          .filter((l) => l && !l.startsWith('Sound: ')),
      ),
    ),
  ];
  const panelMeta = [
    round ? `${round.company} · Interview` : categoryGroup(block.category),
    origin(block),
  ].join(' · ');
  return (
    <BlockRowShell
      id={`block-${block.id}`}
      hidden={props.heroBlockId === block.id}
      compact={day === today}
      resolution={resolution}
      unresolved={unresolved}
      justDone={
        resolution === 'done' &&
        !!block.completedAt &&
        +now - +block.completedAt < JUST_DONE_MS
      }
      justAdded={
        !block.routineKey &&
        +now - +block.createdAt < JUST_DONE_MS &&
        (resolution === 'upcoming' || resolution === 'current')
      }
      time={
        <>
          <TimeRange
            text={clockRange(block.plannedStart, block.plannedEnd, zone)}
          />
          {dayKey(block.plannedEnd, zone) !== day && (
            <span className="sr-only">
              {' '}
              to {formatInTimeZone(block.plannedEnd, zone, 'd MMM, h:mm a')}
            </span>
          )}
        </>
      }
      icon={
        round ? (
          <Briefcase
            size={16}
            aria-hidden="true"
            className={CATEGORY_ICON}
            data-ui="category-icon"
          />
        ) : (
          <CategoryIcon category={block.category} size={16} mark={title} />
        )
      }
      title={title}
      meta={meta}
      status={
        upNext
          ? 'Up next'
          : resolution === 'upcoming'
            ? 'Planned'
            : // The row's own line already says it ("Time passed, nothing recorded").
              resolution === 'not-recorded'
              ? ''
              : resolutionText[resolution]
      }
      statusTone={
        upNext ? 'up-next' : resolution === 'upcoming' ? 'planned' : undefined
      }
      side={
        <>
          <div data-part="actions" className={ROW_ACTIONS}>
            {round && (
              <Link
                {...buttonProps({ variant: 'link' })}
                href={`/jobs/${round.applicationId}#round-${round.id}`}
                prefetch={false}
              >
                Open prep{round.openPrep ? ` (${round.openPrep} open)` : ''}
              </Link>
            )}
            {/* A row with time recorded needs a decision, not more time (WI-098): Mark done
                or Let go on the row; Log time stays in ⋯ and the modal. */}
            {resolution === 'needs-update' && (
              <ActionForm
                action={executionAction}
                broadcast="blocks"
                className="contents [&_[data-ui~=link-button]]:min-h-7 [&_[data-ui~=link-button]]:text-[15px] [&_[data-ui~=link-button]]:font-medium [&_[data-ui~=link-button]]:text-ink-2 [&_[data-ui~=link-button]:hover]:text-primary [&_[data-ui~=link-button]:hover]:underline"
              >
                <input type="hidden" name="id" value={block.id} />
                <input type="hidden" name="reason" value="Let go" />
                {!doneLocked && (
                  <button
                    {...buttonProps({ variant: 'link' })}
                    name="action"
                    value="complete"
                  >
                    Done<span className="sr-only">: {title}</span>
                  </button>
                )}
                <button
                  {...buttonProps({ variant: 'link' })}
                  name="action"
                  value="skip"
                >
                  Let go<span className="sr-only">: {title}</span>
                </button>
              </ActionForm>
            )}
            {/* Started and not worked through: its time is adjusted to what was done, and Done
                opens (WI-182). */}
            {resolution === 'needs-update' && doneLocked && !round && (
              <DoneAt
                blockId={block.id}
                title={title}
                line="Done opens when its timer ends."
                minutes={minutes(block.plannedStart, block.plannedEnd)}
              />
            )}
            {/* A goal whose time passed has the same two answers here as at the top of the
                day (2026-12-04): Done and Move. Time for it is added from the menu. */}
            {resolution === 'not-recorded' && (
              <>
                <ActionForm
                  action={executionAction}
                  broadcast="blocks"
                  className="contents [&_[data-ui~=link-button]]:min-h-7 [&_[data-ui~=link-button]]:text-[15px] [&_[data-ui~=link-button]]:font-medium [&_[data-ui~=link-button]]:text-ink-2 [&_[data-ui~=link-button]:hover]:text-primary [&_[data-ui~=link-button]:hover]:underline"
                >
                  <input type="hidden" name="id" value={block.id} />
                  <button
                    {...buttonProps({ variant: 'secondary', size: 'small' })}
                    name="action"
                    value="complete"
                    aria-label={`Done: ${title}`}
                  >
                    <Check size={14} aria-hidden="true" /> Done
                  </button>
                </ActionForm>
                <PanelButton
                  panel={panelId}
                  focus="edit"
                  {...buttonProps({ variant: 'secondary', size: 'small' })}
                  aria-label={`Move: ${title}`}
                >
                  Move
                </PanelButton>
              </>
            )}
            {/* A counted goal counts one more here too, as on Goal (2026-12-05). */}
            {day === today &&
              props.counted?.[block.id] &&
              ['PLANNED', 'IN_PROGRESS'].includes(block.status) && (
                <FinishGoal
                  goalId={props.counted[block.id].goalId}
                  title={props.counted[block.id].title}
                  requestId={randomUUID()}
                  left={props.counted[block.id].left}
                  unit={props.counted[block.id].unit}
                  small
                />
              )}
            <ExecutionControls
              block={block}
              // Done on its own day, once its time is over or work was recorded (WI-180).
              doneLocked={doneLocked}
              canStart={day === today}
              hideStart={launcherBlockId === block.id}
              more
              canDelete={!block.sessions.length}
              resume={resolution === 'paused'}
              keepDone={props.keepDone?.has(block.id)}
              extra={
                resolution === 'not-recorded' ? (
                  <PanelButton
                    panel={panelId}
                    focus="log"
                    {...buttonProps({ variant: 'secondary', size: 'small' })}
                  >
                    Add time
                  </PanelButton>
                ) : null
              }
            />
          </div>
          <PanelButton
            panel={panelId}
            data-part="details"
            className={ROW_DETAILS}
            aria-label={`Details: ${title}`}
          >
            <ChevronRight size={18} aria-hidden="true" />
          </PanelButton>
        </>
      }
    >
      <SidePanel id={panelId} title={title} variant="modal">
        <p className={MUTED}>
          {clockTime(block.plannedStart, zone)}–
          {clockTime(block.plannedEnd, zone)} · {panelMeta}
        </p>
        {target && (
          <p>
            <Link prefetch={false} {...linkProps()} href={target.href}>
              {target.label}: {target.title}
            </Link>
          </p>
        )}
        {block.description && <p>{block.description}</p>}
        {block.skipReason && (
          <p className={MUTED}>Skipped: {block.skipReason}</p>
        )}
        {/* One record (WI-068): however many times the block was paused and resumed, its
            time reads as one total. It goes with the block, in one Delete (WI-070). */}
        {block.sessions.length > 0 && (
          <section
            className="mt-3 mb-1 flex flex-wrap items-baseline gap-x-3 gap-y-1 rounded-[10px] bg-surface-2 px-3 py-2.5 [&_.inline-delete]:ml-auto [&_p]:m-0"
            aria-label="Recorded time"
          >
            <p>
              <strong>Recorded {sessionLength(recorded, allEnded)}</strong>
              {!allEnded && <span className={MUTED}> · running</span>}
            </p>
            {notes.length > 0 && (
              <ul
                className={ui(PLAIN_LIST, 'basis-full text-[14px] text-ink-2')}
              >
                {notes.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            )}
          </section>
        )}
        <DetailTabs
          items={[
            {
              key: 'log',
              label: 'Log time',
              content: (
                <ManualSessionForm
                  block={block}
                  day={day}
                  zone={zone}
                  now={now}
                />
              ),
            },
            {
              key: 'edit',
              label: 'Edit',
              content: (
                <BlockForm
                  block={block}
                  day={day}
                  zone={zone}
                  goals={goals}
                  kinds={props.kinds}
                />
              ),
            },
          ]}
        />
        {/* One Delete for the block and its time (WI-070). Recorded time asks once, in
            place; either way the modal closes and the Undo above the list brings both back.
            A finished goal keeps its time and has no Delete (WI-156). */}
        {allEnded && block.status !== 'COMPLETED' && (
          <div className="mt-3 border-t border-divider pt-2.5">
            {block.sessions.length ? (
              <ConfirmDelete
                action={deleteBlockAction}
                id={block.id}
                label="Remove this goal"
                question={`Remove ${title} and its ${sessionLength(recorded, true)} recorded?`}
                broadcast="blocks"
                closeOnSuccess
              />
            ) : (
              <ActionForm
                action={deleteBlockAction}
                broadcast="blocks"
                closeOnSuccess
                label={`Remove ${title}`}
              >
                <input type="hidden" name="id" value={block.id} />
                <Button variant="destructive" size="small">
                  Remove this goal
                </Button>
              </ActionForm>
            )}
          </div>
        )}
      </SidePanel>
    </BlockRowShell>
  );
}
