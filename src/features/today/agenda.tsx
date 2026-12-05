import Link from 'next/link';
import { ArrowRight, Briefcase, ChevronRight, Plus } from 'lucide-react';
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
import { BlockRowShell } from '@/features/schedule/block-row';
import { rowMeta } from '@/features/schedule/row';
import { categoryGroup } from '@/lib/categories';
import { dayKey, minutes } from '@/lib/time';
import type { ReactNode } from 'react';
import type { ActualSession, TimeBlock } from '@/generated/prisma/client';
import {
  blockResolution,
  blockTitle,
  earlierFold,
  formatDuration,
  groupAgenda,
  hhmm,
  planCountLine,
  resolutionText,
  type AgendaEntry,
  type RoundLike,
} from './domain';
import { StatusIcon } from '@/features/schedule/block-row';
import { EarlierFold } from './earlier-fold';
import { PanelButton, SidePanel } from './panels';
import { DetailTabs } from './detail-tabs';

type Block = TimeBlock & { sessions: ActualSession[] };
type Props = {
  entries: AgendaEntry[];
  blocks: Block[];
  day: string;
  today: string;
  zone: string;
  now: Date;
  goals: { id: string; title: string }[];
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
  const { entries, day, today, now, zone } = props;
  const isToday = day === today;
  const groups = groupAgenda(entries, now, isToday);
  // Earlier folds its settled rows into one line (WI-077); open rows stay above it.
  const earlier = isToday
    ? earlierFold(groups.earlier, now)
    : { open: groups.earlier, folded: [], label: '' };
  const sections: [string, AgendaEntry[]][] = isToday
    ? [
        ['Earlier', earlier.open],
        ['Now', groups.now],
        ['Later', groups.later],
      ]
    : [['', groups.later]];
  // The day's blocks as chips (WI-077): every live block in time order, each opening its
  // details, so the whole day reads in one row before the list.
  const chips = isToday
    ? [...groups.earlier, ...groups.now, ...groups.later].flatMap((e) =>
        e.kind === 'block'
          ? [{ entry: e, resolution: blockResolution(e.block, now) }]
          : [],
      )
    : [];
  const rows = (list: AgendaEntry[]) =>
    list.map((entry) =>
      entry.kind === 'block' ? (
        <BlockRow key={entry.key} entry={entry} {...props} />
      ) : (
        <RoundRow key={entry.key} round={entry.round} zone={props.zone} />
      ),
    );
  return (
    <section
      className={`agenda${isToday ? ' is-compact' : ''}`}
      aria-labelledby="agenda-heading"
    >
      <div className="agenda-head">
        {/* Today's plan as one timeline (WI-065): Done, Up next, Planned, Cancelled apart. */}
        <div className="agenda-head-text">
          <h2 id="agenda-heading" className="agenda-heading">
            {isToday ? "Today's goals" : "This day's goals"}
          </h2>
          {props.blocks.length > 0 && (
            <p className="muted agenda-sub">
              {planCountLine(props.blocks, now, day < today)}
            </p>
          )}
        </div>
        {/* A centred modal with its own scroll (WI-069), never the page's. */}
        <PanelButton
          panel="add-block"
          className="link-button agenda-add-button"
          data-shortcut="add-block"
        >
          <Plus size={16} aria-hidden="true" /> Add a goal
        </PanelButton>
        <SidePanel id="add-block" title="Add a goal" variant="modal">
          {props.addForm}
        </SidePanel>
      </div>
      <FeedbackOutlet channel="blocks" className="mb-3" />
      {props.untimed}
      {chips.length > 1 && (
        <ol className="plain-list plan-chips" aria-label="The day's goals">
          {chips.map(({ entry, resolution }) => (
            <li key={entry.key}>
              <PanelButton
                panel={`block:${entry.block.id}`}
                className={`plan-chip is-${resolution}`}
              >
                <StatusIcon resolution={resolution} />
                <span className="plan-chip-time">
                  {hhmm(entry.block.plannedStart, zone)}
                </span>
                <span className="plan-chip-title">
                  {blockTitle(entry.block, entry.round)}
                </span>
              </PanelButton>
            </li>
          ))}
        </ol>
      )}
      {earlier.folded.length > 0 && (
        <EarlierFold label={earlier.label}>
          <ol className="plain-list agenda-rows">{rows(earlier.folded)}</ol>
        </EarlierFold>
      )}
      {/* Today's own empty state is the card above the list (WI-152). */}
      {!entries.length && !props.untimedCount && !isToday && (
        <p className="empty">
          {day < today
            ? 'Nothing was planned for this day.'
            : 'Nothing planned yet.'}{' '}
          <Link className="link" href="/calendar" prefetch={false}>
            {props.hasRoutines
              ? 'Open the week on Goal'
              : 'Set up routines on Goal'}{' '}
            <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </p>
      )}
      <ol className="plain-list agenda-list">
        {sections.map(([label, list]) =>
          list.length ? (
            <li key={label || 'all'} className="agenda-group">
              {label && (
                <p
                  className={`agenda-label${label === 'Now' ? ' is-now' : ''}`}
                >
                  {label}
                </p>
              )}
              <ol className="plain-list agenda-rows">{rows(list)}</ol>
            </li>
          ) : null,
        )}
      </ol>
      {/* Work already done is one visible link from the list (WI-152), not only in More. */}
      {isToday && (
        <p className="m-0 mt-3">
          <PanelButton panel="log-work" className="link-button">
            Log what I did
          </PanelButton>
        </p>
      )}
      {groups.cancelled.length > 0 && (
        <Disclosure
          variant="link"
          label={`Cancelled · ${groups.cancelled.length}`}
          className="agenda-cancelled"
        >
          <ol className="plain-list agenda-rows is-cancelled-list">
            {groups.cancelled.map((entry) =>
              entry.kind === 'block' ? (
                <BlockRow key={entry.key} entry={entry} {...props} />
              ) : null,
            )}
          </ol>
        </Disclosure>
      )}
      <p className="agenda-foot">
        <Link className="link" href="/calendar" prefetch={false}>
          View full schedule <ArrowRight size={14} aria-hidden="true" />
        </Link>
      </p>
    </section>
  );
}

function RoundRow({ round, zone }: { round: RoundLike; zone: string }) {
  return (
    <li className="agenda-row is-interview">
      <span className="agenda-time">{hhmm(round.scheduledStart, zone)}</span>
      <span className="agenda-dot" aria-hidden="true" />
      <div className="agenda-body">
        <h3 className="agenda-title">
          <Briefcase size={16} aria-hidden="true" className="category-icon" />
          {round.company} — {round.title}
        </h3>
        <p className="agenda-meta">
          Interview
          {round.scheduledEnd
            ? ` · Until ${hhmm(round.scheduledEnd, zone)}`
            : ''}
          {' · not on your schedule'}
        </p>
      </div>
      <div className="agenda-side">
        <div className="agenda-actions">
          <Link
            className="link-button"
            href={`/jobs/${round.applicationId}#round-${round.id}`}
            prefetch={false}
          >
            Open prep{round.openPrep ? ` (${round.openPrep} open)` : ''}
          </Link>
          {round.meetingUrl && (
            <ResourceLink url={round.meetingUrl}>Meeting link</ResourceLink>
          )}
        </div>
      </div>
    </li>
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
  const meta = rowMeta(block, round, now, zone);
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
          {hhmm(block.plannedStart, zone)}
          {dayKey(block.plannedEnd, zone) !== day && (
            <span className="sr-only">
              {' '}
              to {formatInTimeZone(block.plannedEnd, zone, 'MMM d, HH:mm')}
            </span>
          )}
        </>
      }
      icon={
        round ? (
          <Briefcase size={16} aria-hidden="true" className="category-icon" />
        ) : (
          <CategoryIcon category={block.category} size={16} />
        )
      }
      title={title}
      meta={meta}
      status={
        upNext
          ? 'Up next'
          : resolution === 'upcoming'
            ? 'Planned'
            : resolutionText[resolution]
      }
      statusTone={
        upNext ? 'up-next' : resolution === 'upcoming' ? 'planned' : undefined
      }
      side={
        <>
          <div className="agenda-actions">
            {round && (
              <Link
                className="link-button"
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
                className="row-decide"
              >
                <input type="hidden" name="id" value={block.id} />
                <input type="hidden" name="reason" value="Let go" />
                <button className="link-button" name="action" value="complete">
                  Mark done<span className="sr-only">: {title}</span>
                </button>
                <button className="link-button" name="action" value="skip">
                  Let go<span className="sr-only">: {title}</span>
                </button>
              </ActionForm>
            )}
            {resolution === 'not-recorded' && (
              <>
                <PanelButton
                  panel={panelId}
                  focus="log"
                  className="link-button"
                >
                  Log time
                </PanelButton>
                <PanelButton
                  panel={panelId}
                  focus="edit"
                  className="link-button"
                >
                  Reschedule
                </PanelButton>
              </>
            )}
            <ExecutionControls
              block={block}
              canStart={day === today}
              hideStart={launcherBlockId === block.id}
              more
              canDelete={!block.sessions.length}
              resume={resolution === 'paused'}
            />
          </div>
          <PanelButton
            panel={panelId}
            className="agenda-details"
            aria-label={`Details: ${title}`}
          >
            <ChevronRight size={18} aria-hidden="true" />
          </PanelButton>
        </>
      }
    >
      <SidePanel id={panelId} title={title} variant="modal">
        <p className="muted">
          {hhmm(block.plannedStart, zone)}–{hhmm(block.plannedEnd, zone)} ·{' '}
          {panelMeta}
        </p>
        {target && (
          <p>
            <Link prefetch={false} className="link" href={target.href}>
              {target.label}: {target.title}
            </Link>
          </p>
        )}
        {block.description && <p>{block.description}</p>}
        {block.skipReason && (
          <p className="muted">Skipped: {block.skipReason}</p>
        )}
        {/* One record (WI-068): however many times the block was paused and resumed, its
            time reads as one total. It goes with the block, in one Delete (WI-070). */}
        {block.sessions.length > 0 && (
          <section className="row-recorded" aria-label="Recorded time">
            <p>
              <strong>Recorded {sessionLength(recorded, allEnded)}</strong>
              {!allEnded && <span className="muted"> · running</span>}
            </p>
            {notes.length > 0 && (
              <ul className="plain-list row-recorded-notes">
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
                <BlockForm block={block} day={day} zone={zone} goals={goals} />
              ),
            },
          ]}
        />
        {/* One Delete for the block and its time (WI-070). Recorded time asks once, in
            place; either way the modal closes and the Undo above the list brings both back. */}
        {allEnded && (
          <div className="row-danger">
            {block.sessions.length ? (
              <ConfirmDelete
                action={deleteBlockAction}
                id={block.id}
                label="Delete this goal"
                question={`Delete ${title} and its ${sessionLength(recorded, true)} recorded?`}
                broadcast="blocks"
                closeOnSuccess
              />
            ) : (
              <ActionForm
                action={deleteBlockAction}
                broadcast="blocks"
                closeOnSuccess
                label={`Delete ${title}`}
              >
                <input type="hidden" name="id" value={block.id} />
                <Button variant="destructive" className="small">
                  Delete this goal
                </Button>
              </ActionForm>
            )}
          </div>
        )}
      </SidePanel>
    </BlockRowShell>
  );
}
