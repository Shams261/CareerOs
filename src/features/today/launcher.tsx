import { BIG_TIMER } from '@/features/execution/timer-class';
import { cn } from '@/lib/utils';
import { clockTime, dayKey, minutes } from '@/lib/time';
import { DoneAt } from '@/features/execution/adjust-time';
import { doneRefused, workedMs } from '@/features/week/domain';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { LiveCountdown, LiveTimer } from '@/features/execution/live';
import {
  focusWindow,
  intentionOf,
  pausedLeft,
  recordedBefore,
} from '@/features/execution/focus-domain';
import { clock } from '@/features/execution/ring';
import { stopUnlinkedAction } from '@/features/schedule/actions';
import { nextAfter } from '@/features/schedule/launcher';
import { ExecutionControls } from '@/features/schedule/forms';
import { categoryGroup } from '@/lib/categories';
import type { TimeBlock } from '@/generated/prisma/client';
import {
  blockTitle,
  type LauncherState,
  type RoundLike,
  startsInLabel,
} from './domain';
import {
  blockResolution,
  recordedMinutes,
  recordedText,
  type BlockLike,
} from '@/features/schedule/row';
import { PanelButton } from './panels';
import { buttonProps, linkProps } from '@/components/ui/button-class';
import {
  EYEBROW,
  STATEMENT,
  LIVE_COUNTDOWN_BAR,
  LIVE_COUNTDOWN_OF,
  LIVE_COUNTDOWN_PAUSED_FULL,
  ui,
  LIVE_TIMER,
} from '@/components/ui/classes';

/** The launcher's own states. The rest of Today's top is in `hero.tsx` (WI-152). */
export type LiveState = Extract<
  LauncherState,
  { kind: 'running' | 'current' | 'next' }
>;

/**
 * The compact focus launcher: one surface, one primary action on the right, the timer
 * above it while a session runs. Its child order never changes between states so a save
 * re-renders it in place. Since WI-152 it is shown only while there is a session in hand or a
 * goal that is on or next; the other states of Today's top are in `hero.tsx`.
 */
export function Launcher({
  state,
  blocks,
  rounds,
  zone,
  now,
}: {
  /** A session in hand, a goal that is on now, or the next one (WI-152). */
  state: LiveState;
  blocks: TimeBlock[];
  rounds: RoundLike[];
  zone: string;
  now: Date;
}) {
  const full = (id: string) => blocks.find((b) => b.id === id) ?? null;
  const roundOf = (block: { interviewRoundId: string | null } | null) =>
    block?.interviewRoundId
      ? (rounds.find((r) => r.id === block.interviewRoundId) ?? null)
      : null;
  let eyebrow = '',
    title = '',
    context: React.ReactNode = null,
    action: React.ReactNode = null,
    next: React.ReactNode = null,
    timer: React.ReactNode = null;
  const prepLink = (round: RoundLike) => (
    <Link
      {...linkProps()}
      href={`/jobs/${round.applicationId}#round-${round.id}`}
      prefetch={false}
    >
      Open prep{round.openPrep ? ` (${round.openPrep} open)` : ''}{' '}
      <ArrowRight size={14} aria-hidden="true" />
    </Link>
  );
  if (state.kind === 'running') {
    const block = state.block ? full(state.block.id) : null;
    const round = roundOf(block);
    eyebrow = `In session · Since ${clockTime(state.session.startedAt, zone)}`;
    title = block
      ? blockTitle(block, round)
      : (state.session.title ?? categoryGroup(state.session.category));
    const intention = intentionOf(state.session.notes);
    context = (
      <>
        {round
          ? `${round.company} · Interview`
          : (block
              ? categoryGroup(block.category)
              : categoryGroup(state.session.category)
            ).replace(/^Other$/, '')}
        {round && <> · {prepLink(round)}</>}
        {intention && (
          <span className="mt-1 block italic text-ink-2">“{intention}”</span>
        )}
      </>
    );
    // Like Focus (WI-060): time left to the block's target, continuing from the time
    // recorded before a pause (WI-068), else time since the start.
    const ring = block
      ? focusWindow({
          startedAt: state.session.startedAt,
          plannedStart: block.plannedStart,
          plannedEnd: block.plannedEnd,
          doneBefore: recordedBefore(
            (block as unknown as BlockLike).sessions.filter((s) => s.endedAt),
          ),
        })
      : null;
    timer = ring ? (
      <LiveCountdown
        startedAt={ring.start.toISOString()}
        target={ring.target.toISOString()}
      />
    ) : (
      <LiveTimer
        startedAt={state.session.startedAt.toISOString()}
        className={BIG_TIMER}
      />
    );
    // Done once the goal's time is over (WI-182, the owner's rule of 2026-12-16): a running
    // session does not open it; till then the card says when, with Adjust time.
    const locked =
      !!block &&
      !round &&
      !!doneRefused(
        {
          day: dayKey(block.plannedStart, zone),
          start: block.plannedStart,
          end: block.plannedEnd,
          workedMs: workedMs((block as unknown as BlockLike).sessions, now),
        },
        now,
        zone,
      );
    // When it opens: the timer's end, its whole length worked.
    const opensAt = ring?.target ?? block?.plannedEnd;
    action = block ? (
      <>
        <ExecutionControls
          block={{ ...block, status: 'IN_PROGRESS' }}
          current
          launcher
          primaryOnly
          doneLocked={locked}
        />
        {locked && !round && (
          <DoneAt
            blockId={block.id}
            title={title}
            line={`Done opens at ${clockTime(opensAt!, zone)}, when its timer ends.`}
            minutes={minutes(block.plannedStart, block.plannedEnd)}
            className="w-full basis-full [grid-column:1/-1]"
          />
        )}
      </>
    ) : (
      <ActionForm action={stopUnlinkedAction} toast>
        <input type="hidden" name="id" value={state.session.id} />
        <Button>Stop session</Button>
      </ActionForm>
    );
    // A goal already on now is next too (WI-167, T1-7), never skipped for a later one.
    const found = nextAfter(
      blocks as unknown as BlockLike[],
      block?.id ?? null,
      now,
    );
    const after = found ? full(found.id) : null;
    if (after)
      next = `Next: ${blockTitle(after, roundOf(after))} · ${clockTime(after.plannedStart, zone)}`;
  } else if (state.kind === 'current' || state.kind === 'next') {
    const block = full(state.block.id)!;
    const round = roundOf(block);
    // Paused (WI-067): time recorded, no session running; the card says how far it got.
    const withSessions = block as unknown as BlockLike;
    const paused = blockResolution(withSessions, now) === 'paused';
    eyebrow = paused
      ? `Paused · ${recordedText(recordedMinutes(withSessions, now))} so far`
      : `${state.kind === 'current' ? 'Now' : 'Up next'} · ${clockTime(block.plannedStart, zone)}–${clockTime(block.plannedEnd, zone)}`;
    title = blockTitle(block, round);
    // The kind is left out when it only repeats the title ("DSA" under "DSA", WI-058).
    const kind = round
      ? `${round.company} · Interview`
      : categoryGroup(block.category);
    // A paused block says what is left of it, never "Starts in" (WI-068).
    const left = paused
      ? pausedLeft(
          block.plannedStart,
          block.plannedEnd,
          recordedBefore(withSessions.sessions),
        )
      : 0;
    const facts = [
      // A goal with no kind says nothing where its kind would be.
      round || (kind !== 'Other' && kind.toLowerCase() !== title.toLowerCase())
        ? kind
        : null,
      !paused && state.kind === 'next'
        ? `Starts in ${startsInLabel(block.plannedStart, now)}`
        : null,
      paused || state.kind !== 'next'
        ? `Until ${clockTime(block.plannedEnd, zone)}`
        : null,
    ].filter(Boolean);
    context = (
      <>
        {facts.join(' · ')}
        {round && <> · {prepLink(round)}</>}
      </>
    );
    const lockedNext =
      !round &&
      !!doneRefused(
        {
          day: dayKey(block.plannedStart, zone),
          start: block.plannedStart,
          end: block.plannedEnd,
          workedMs: workedMs(withSessions.sessions, now),
        },
        now,
        zone,
      );
    action = (
      <>
        <ExecutionControls
          block={block}
          current
          launcher
          primaryOnly
          resume={paused}
          // Done once its time is over or work was recorded on it (WI-180).
          doneLocked={lockedNext}
        />
        {/* On now and not done yet: when Done opens, and Adjust time (WI-182). */}
        {lockedNext && (state.kind === 'current' || paused) && !round && (
          <DoneAt
            blockId={block.id}
            title={title}
            line={
              paused
                ? 'Done opens when its timer ends.'
                : `Done opens at ${clockTime(block.plannedEnd, zone)}, when its time is over.`
            }
            minutes={minutes(block.plannedStart, block.plannedEnd)}
            className="order-last w-full basis-full [grid-column:1/-1]"
          />
        )}
        {/* Start and Move (WI-152): Move opens the goal's day, start and length. An
            interview is moved from its application, where the round is. */}
        {!round && (
          <PanelButton
            panel={`block:${block.id}`}
            focus="edit"
            {...buttonProps({ variant: 'secondary' })}
          >
            Move
          </PanelButton>
        )}
      </>
    );
    // The time left, held, in the running countdown's place (WI-070).
    if (paused) {
      const total = +block.plannedEnd - +block.plannedStart;
      const fraction = total > 0 ? Math.min(1, 1 - left / total) : 1;
      timer = (
        <div className={LIVE_COUNTDOWN_PAUSED_FULL} data-ui="live-countdown">
          <time
            className={ui(LIVE_TIMER, BIG_TIMER, 'text-ink-2')}
            data-ui="live-timer"
          >
            {left > 0 ? clock(left) : 'Time is up'}
          </time>
          <span className={LIVE_COUNTDOWN_OF}>
            {left > 0
              ? `left of ${Math.round(total / 60_000)} min`
              : `${Math.round(total / 60_000)} min`}
          </span>
          <span
            className={LIVE_COUNTDOWN_BAR}
            data-ui="countdown-bar"
            role="progressbar"
            aria-label="Session time used"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(fraction * 100)}
          >
            <i style={{ width: `${fraction * 100}%` }} />
          </span>
        </div>
      );
    }
    if (state.kind === 'current' && state.next)
      next = `Next: ${state.next.title} · ${clockTime(state.next.plannedStart, zone)}`;
  }
  const live = state.kind === 'running';
  return (
    <section
      // The first, large row of the day's card: one column, the tint is its wrapper's.
      className="grid grid-cols-1 items-center gap-x-6 gap-y-2 px-5 py-8 phone:px-4 phone:py-5"
      aria-label="Current focus"
      data-launcher
    >
      <div className="min-w-0">
        <p className={ui(EYEBROW, 'flex items-center gap-2 text-ink-2')}>
          <span
            className={cn(
              'size-[9px] rounded-full bg-primary',
              live ? 'inline-block' : 'hidden',
            )}
            aria-hidden="true"
          />
          {eyebrow}
        </p>
        <h2 className={cn('mt-1 mb-0.5 [overflow-wrap:anywhere]', STATEMENT)}>
          {title}
        </h2>
        <p className="m-0 text-body text-ink-2 [&_[data-ui~=link]]:text-[length:inherit] [&_[data-ui~=link]]:font-medium [&_[data-ui~=link]]:text-primary [&_[data-ui~=link]]:no-underline [&_[data-ui~=link]:hover]:underline">
          {context}
        </p>
        <div className="mt-3.5 border-t border-divider pt-3 text-row-2 text-ink-2 empty:hidden">
          {next}
        </div>
      </div>
      <div className="flex max-w-[320px] flex-col items-start gap-2 justify-self-start phone:items-stretch [&_[data-ui~=live-countdown]]:justify-items-start">
        {timer}
        {/* A result wraps under its button instead of widening the side (WI-066). */}
        {/* The primary is the app's own button (WI-168, UX-7): the same size as every Done. */}
        <div className="flex items-center gap-2 [&_[data-ui~=actions]]:m-0 [&_[data-ui~=actions]]:justify-end phone:[&_[data-ui~=actions]]:justify-start phone:[&_[data-ui~=actions]_[data-ui~=button]:not([data-ui~=secondary])]:flex-auto [&_[data-ui~=form-success]]:max-w-[320px] [&_[data-ui~=form-success]]:text-right [&_[data-ui~=form-success]]:whitespace-normal">
          {action}
        </div>
      </div>
    </section>
  );
}
