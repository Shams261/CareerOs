'use client';
import { isSunday } from '@/lib/day';
import { RumiPose } from '@/features/agent/pose';
import { RumiMark } from '@/features/agent/mark';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { cn } from '@/lib/utils';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { AGENT_NAME } from '@/features/agent/constants';
import { askRumi, prefillRumi } from '@/features/agent/events';
import { ListenLine } from '@/features/agent/voice';
import { lineHeading, PART_WORDS } from '@/features/agent/text';
import {
  letGoAction,
  moveToTomorrowAction,
  nudgeFeedbackAction,
  restDayAction,
} from './actions';
import { buttonProps } from '@/components/ui/button-class';
import { ACTIONS as ACTION_ROW, MUTED, ui } from '@/components/ui/classes';

// One calm card (WI-028). Its paragraphs sit tight, a form's messages among them; the card
// takes the focus when its link is followed, and shows a ring only for the keyboard.
const CARD =
  'mx-0 mt-0 mb-3 grid gap-2 rounded-lg border border-border bg-surface px-5 py-[18px] [box-shadow:var(--shadow-sm)] focus-visible:[outline-offset:2px] focus-visible:[outline:2px_solid_var(--focus)] [&_p:not(.sr-only)]:m-0 [&:focus:not(:focus-visible)]:[outline:none]';
// Rumi's line keeps its pose in the top corner: the heading and the line leave it room.
const POSE_ROOM = 'pr-24';
// The goal the nudge is about, on a quiet strip.
const BLOCK =
  'flex flex-wrap justify-between gap-2.5 rounded-md bg-surface-2 px-3 py-[9px] text-[15px]';
// The next steps wrap in a row; a phone sets them two to a line at a thumb's height.
const ACTIONS =
  'mt-1 flex flex-wrap gap-2 phone:grid phone:grid-cols-[1fr_1fr] phone:[&_[data-ui~=button]]:min-h-11 phone:[&_[data-ui~=button]]:justify-center';
// What will change, then Confirm and Back.
const CONFIRM =
  'mt-1 grid gap-2 [&_[data-ui~=actions]]:m-0 [&_p:not(.sr-only)]:mb-2.5';
// "Useful?" and its answers on one line, each answer a link in the line's own flow.
const FEEDBACK =
  'flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[14px] [&_[data-ui~=link-button]]:inline-flex [&_[data-ui~=link-button]]:items-center [&_fieldset]:contents';

export type NudgeCardProps = {
  nudge: {
    id: string;
    kind: 'morning' | 'midday' | 'evening' | 'block';
    body: string;
    /** Rumi wrote this line (WI-101). */
    rumi?: boolean;
  };
  /** The study block the nudge is about, when it is still on today's plan. */
  block: {
    id: string;
    title: string;
    window: string;
    /** "Tue 28 · 18:00–19:00" for the move preview. */
    tomorrow: string;
    status: string;
  } | null;
  day: string;
};

/**
 * Today's study nudge (WI-028, and WI-039's block-start nudge): the facts, the block it is
 * about, and calm next steps. Starting goes through Focus; moving, letting go and resting
 * show what will change and wait for Confirm.
 */
export function NudgeCard({ nudge, block, day }: NudgeCardProps) {
  const router = useRouter();
  const [confirm, setConfirm] = useState<'move' | 'rest' | 'letgo' | null>(
    null,
  );
  const evening = nudge.kind === 'evening';
  const started = nudge.kind === 'block';
  const midday = nudge.kind === 'midday';
  const rumi = !!nudge.rumi && !started;
  const heading = rumi
    ? lineHeading(nudge.kind as 'morning' | 'midday' | 'evening', AGENT_NAME)
    : evening
      ? 'Study check-in'
      : started
        ? 'Goal started'
        : midday
          ? 'This afternoon'
          : 'Good morning';
  const go = (href: string) => router.push(href);
  return (
    <section
      id="study-nudge"
      className={ui(CARD, rumi && 'relative')}
      aria-labelledby="study-nudge-heading"
      tabIndex={-1}
    >
      {rumi && (
        <RumiPose
          pose={evening ? 'writing' : midday ? 'working' : 'morning-coffee'}
          size={88}
          className="absolute top-2.5 right-3"
        />
      )}
      <h2
        id="study-nudge-heading"
        className={cn(
          'm-0 text-[19px]',
          rumi && `flex items-center gap-2 ${POSE_ROOM}`,
        )}
      >
        {rumi && <RumiMark size={24} />}
        {heading}
      </h2>
      <p className={cn('text-ink-2', rumi && POSE_ROOM)}>{nudge.body}</p>
      {block && (
        <p className={BLOCK}>
          <span>
            <b>{block.window}</b> · {block.title}
          </span>
          <span className={MUTED}>
            {evening
              ? 'Not recorded'
              : started
                ? 'Not started'
                : midday
                  ? 'Next'
                  : 'Planned'}
          </span>
        </p>
      )}
      {confirm === 'move' && block ? (
        <ActionForm
          action={moveToTomorrowAction}
          label={`Move ${block.title} to tomorrow`}
          broadcast="nudge"
          className={CONFIRM}
        >
          <input type="hidden" name="id" value={block.id} />
          <p>Moves to {block.tomorrow}.</p>
          <div className={ACTION_ROW} data-ui="actions">
            <Button>Confirm move</Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setConfirm(null)}
            >
              Back
            </Button>
          </div>
        </ActionForm>
      ) : confirm === 'letgo' && block ? (
        <ActionForm
          action={letGoAction}
          label={`Let go of ${block.title}`}
          broadcast="nudge"
          className={CONFIRM}
        >
          <input type="hidden" name="id" value={block.id} />
          <p>Let go of {block.title} for today? It is marked skipped.</p>
          <div className={ACTION_ROW} data-ui="actions">
            <Button>Let go</Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setConfirm(null)}
            >
              Back
            </Button>
          </div>
        </ActionForm>
      ) : confirm === 'rest' ? (
        <ActionForm
          action={restDayAction}
          label="Mark today as a rest day"
          broadcast="nudge"
          className={CONFIRM}
        >
          <input type="hidden" name="day" value={day} />
          <p>Mark today as a rest day? Evening check-ins stop for today.</p>
          <div className={ACTION_ROW} data-ui="actions">
            <Button>Rest today</Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setConfirm(null)}
            >
              Back
            </Button>
          </div>
        </ActionForm>
      ) : (
        <div className={ACTIONS}>
          {block && block.status === 'PLANNED' && (
            <Link
              {...buttonProps({})}
              href={`/focus?block=${block.id}&minutes=20`}
              prefetch={false}
            >
              {evening || started ? 'Start 20 min' : 'Start 20 min now'}
            </Link>
          )}
          {started && block ? (
            <>
              <Button
                type="button"
                variant="secondary"
                onClick={() => setConfirm('move')}
              >
                Move to tomorrow
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={() => setConfirm('letgo')}
              >
                Let go
              </Button>
            </>
          ) : evening ? (
            <>
              {block && (
                <Link
                  {...buttonProps({ variant: 'secondary' })}
                  href={`#block-${block.id}`}
                  prefetch={false}
                >
                  Log what happened
                </Link>
              )}
              {block && (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setConfirm('move')}
                >
                  Move to tomorrow
                </Button>
              )}
              <Button
                type="button"
                variant="secondary"
                onClick={() => setConfirm('rest')}
              >
                Rest today
              </Button>
            </>
          ) : (
            <Link
              {...buttonProps({ variant: 'secondary' })}
              href="/calendar"
              prefetch={false}
            >
              Open the plan
            </Link>
          )}
          {evening && isSunday(day) && (
            // WI-117: Sunday evening, the week ahead is one press away.
            <Button
              type="button"
              variant="secondary"
              onClick={() =>
                askRumi('Plan next week for me, starting Monday', go)
              }
            >
              Plan next week with {AGENT_NAME}
            </Button>
          )}
          {rumi && (
            <>
              <Button
                type="button"
                variant="secondary"
                onClick={() =>
                  askRumi(
                    `About your ${PART_WORDS[nudge.kind as 'morning' | 'midday' | 'evening'].toLowerCase()} line: “${nudge.body}”`,
                    go,
                  )
                }
              >
                Ask {AGENT_NAME} about this
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={() => prefillRumi(`Re “${nudge.body}”: `, go)}
              >
                Reply
              </Button>
              {/* The line only, read by this device's voice (WI-104). */}
              <ListenLine text={nudge.body} />
            </>
          )}
        </div>
      )}
      <ActionForm
        action={nudgeFeedbackAction}
        label="Was this useful?"
        broadcast="nudge"
        className={FEEDBACK}
      >
        <input type="hidden" name="id" value={nudge.id} />
        <span className={MUTED}>Useful?</span>
        {/* WI-145: at least 24 px wide, WCAG 2.2's smallest target. */}
        <button
          {...buttonProps({ variant: 'link' }, 'min-w-6')}
          name="value"
          value="HELPFUL"
        >
          Yes
        </button>
        <button
          {...buttonProps({ variant: 'link' })}
          name="value"
          value="NOT_TODAY"
        >
          Not today
        </button>
        <button
          {...buttonProps({ variant: 'link' })}
          name="value"
          value="TOO_MANY"
        >
          Too many
        </button>
        <Link
          {...buttonProps({ variant: 'link' })}
          href="/settings#reminders"
          prefetch={false}
        >
          Settings
        </Link>
      </ActionForm>
    </section>
  );
}
