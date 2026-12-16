import Link from 'next/link';
import { owner } from '@/server/db';
import { ActionForm } from '@/components/action-form';
import {
  executionAction,
  stopUnlinkedAction,
} from '@/features/schedule/actions';
import { clockTime } from '@/lib/time';
import { LiveLeft, LiveTimer } from './live';
import { focusWindow, pausedLeft, recordedBefore } from './focus-domain';
import { clock } from './ring';
import { PipHost, type PipSession } from './pip';
import { TitleClock } from './title-clock';
import { categoryGroup } from '@/lib/categories';
import { Button } from '@/components/ui/button';
import { latestSession } from './page-data';
import { linkProps } from '@/components/ui/button-class';
import { EYEBROW, MUTED, ui } from '@/components/ui/classes';
import { cn } from '@/lib/utils';

/** The card's label: teal while running, the secondary ink while paused; a phone's strip has none. */
const RUNNING_EYEBROW =
  'look:text-primary look:phone:col-[1/-1] look:phone:hidden';
const PAUSED_EYEBROW =
  'look:text-ink-2 look:phone:col-[1/-1] look:phone:hidden';
/** The card's buttons: compact, at their own width; on a phone the strip keeps them on its line. */
const RUN_BUTTONS =
  'look:[&_[data-ui~=button]]:mt-1 look:[&_[data-ui~=button]]:min-h-8 look:[&_[data-ui~=button]]:justify-self-start look:[&_[data-ui~=button]]:px-2.5 look:[&_[data-ui~=button]]:py-1 look:[&_[data-ui~=button]]:text-[13px] look:phone:[&_[data-ui~=button]]:m-0 look:[&_[data-ui~=live-timer]]:text-[20px] look:[&_[data-ui~=live-timer]]:leading-[1.2]';

/**
 * The card under the search box (WI-070): compact, a teal edge and tint while running, plain
 * while paused (WI-068). On a phone it is a one-line strip (WI-016) that steps aside on Focus and
 * on Home's launcher, where the page holds the session (WI-058).
 */
const RUNNING =
  'look:mx-0 look:-mt-3.5 look:-mb-2.5 look:grid look:gap-0.5 look:rounded-md look:border look:border-primary look:bg-primary-soft look:px-3 look:py-2.5 look:phone:mt-1 look:phone:flex look:phone:grid-cols-[1fr_auto] look:phone:items-center look:phone:gap-2.5 look:phone:px-3 look:phone:py-1.5 look:phone:[&_form]:ml-auto look:phone:[[data-ui~=shell]:has([data-ui~=focus-card],[data-launcher])_&]:hidden';
const PAUSED = ui(RUNNING, 'look:border-border-strong look:bg-surface');
/** The block's title, a link to Home. */
const RUNNING_TITLE =
  'look:text-[14px] look:font-semibold look:[overflow-wrap:anywhere]';
/** A paused block's time left: the biggest thing in the card. */
const RUNNING_LEFT =
  'look:m-0 look:text-[20px] look:leading-[1.2] look:font-semibold look:tabular-nums';

/**
 * The running or paused session, shown in the shell on every page so it is never lost
 * (WI-068: on Today and Focus too, and a paused block keeps its card with Resume). One
 * statement: the owner's running session, else the one that ended last, with its block and
 * that block's finished sessions.
 */
export async function RunningNow() {
  const user = await owner();
  const now = new Date();
  const latest = await latestSession(user.id, now);
  const task = latest?.task ?? null;
  const running = latest && !latest.endedAt ? latest : null;
  // Paused (WI-067): the last session ended, its block is still planned and its slot open.
  const paused =
    !running && task && task.status === 'PLANNED' && task.plannedEnd > now
      ? task
      : null;
  if (!running && !paused) return <PipHost shown={null} />;
  const done = task ? recordedBefore(task.sessions) : 0;
  if (paused) {
    const left = pausedLeft(paused.plannedStart, paused.plannedEnd, done);
    const total = +paused.plannedEnd - +paused.plannedStart;
    const shown: PipSession = {
      key: paused.id,
      title: paused.title,
      startedAt: latest!.endedAt!.toISOString(),
      target: null,
      since: '',
      paused: { left, total },
    };
    return (
      <>
        <PipHost shown={shown} />
        <section
          className={ui(PAUSED, RUN_BUTTONS)}
          aria-label="Paused session"
        >
          <p className={ui(EYEBROW, PAUSED_EYEBROW)}>Paused</p>
          <Link prefetch={false} className={RUNNING_TITLE} href="/today">
            {paused.title}
          </Link>
          <p className={RUNNING_LEFT}>
            {left > 0 ? `${clock(left)} left` : 'Time is up'}
            <span className={ui(MUTED, 'look:font-normal')}>
              {' '}
              · Until {clockTime(paused.plannedEnd, user.timezone)}
            </span>
          </p>
          <ActionForm
            action={executionAction}
            label={`Resume ${paused.title}`}
            broadcast="blocks"
            toast
          >
            <input type="hidden" name="id" value={paused.id} />
            <div className="look:flex look:flex-wrap look:gap-1.5">
              {/* In place (WI-073): the card turns Running; Focus stays a link away. */}
              <Button name="action" value="start">
                Resume<span className="sr-only">: {paused.title}</span>
              </Button>
              {/* No Done here (WI-182): this card shows only while the goal's time is not over,
                  and Done opens when it is. Adjust time is on Home and Focus. */}
            </div>
          </ActionForm>
        </section>
      </>
    );
  }
  const session = running!;
  // The same clock as Today and Focus: time left to the block's target, continuing from the
  // time recorded before a pause (WI-068), else time since the start.
  const ring = task
    ? focusWindow({
        startedAt: session.startedAt,
        plannedStart: task.plannedStart,
        plannedEnd: task.plannedEnd,
        doneBefore: done,
      })
    : null;
  const shown: PipSession = {
    key: task?.id ?? session.id,
    title: task?.title ?? categoryGroup(session.category),
    startedAt: (ring?.start ?? session.startedAt).toISOString(),
    target: ring ? ring.target.toISOString() : null,
    since: `since ${clockTime(session.startedAt, user.timezone)}`,
  };
  return (
    <>
      <PipHost shown={shown} />
      {ring && <TitleClock target={ring.target.toISOString()} />}
      <section
        className={ui(RUNNING, RUN_BUTTONS)}
        aria-label="Running session"
      >
        <p className={ui(EYEBROW, RUNNING_EYEBROW)}>Running</p>
        <Link prefetch={false} className={RUNNING_TITLE} href="/today">
          {shown.title}
        </Link>
        {ring ? (
          <LiveLeft target={ring.target.toISOString()} />
        ) : (
          <LiveTimer startedAt={session.startedAt.toISOString()} />
        )}
        <Link
          {...linkProps('look:justify-self-start look:text-[14px]')}
          href="/focus"
          prefetch={false}
        >
          Focus
        </Link>
        {task ? (
          <ActionForm
            action={executionAction}
            label="Pause the running session"
            broadcast="blocks"
            toast
          >
            <input type="hidden" name="id" value={task.id} />
            <Button variant="secondary" name="action" value="stop">
              Pause<span className="sr-only">: {shown.title}</span>
            </Button>
          </ActionForm>
        ) : (
          <ActionForm
            action={stopUnlinkedAction}
            label="Stop the running session"
          >
            <input type="hidden" name="id" value={session.id} />
            <Button variant="secondary">Stop</Button>
          </ActionForm>
        )}
      </section>
    </>
  );
}
