import { randomUUID } from 'node:crypto';
import Link from 'next/link';
import { Check, Plus } from 'lucide-react';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { clockTime } from '@/lib/time';
import { plural } from '@/lib/copy';
import { executionAction } from '@/features/schedule/actions';
import { letGoDayAction } from './actions';
import { progressWords } from '@/features/week/domain';
import type { WeekGoalView } from '@/features/week/page-data';
import {
  FinishGoal,
  MoveGoal,
  StartGoal,
} from '@/features/quicklog/goal-controls';
import { PanelButton } from './panels';
import { PlanWithRumi } from './plan-with-rumi';
import { buttonProps } from '@/components/ui/button-class';
import { EYEBROW, STATEMENT, ui } from '@/components/ui/classes';
import { cn } from '@/lib/utils';

// The first, large row of the day's card (2026-12-04): tinted, edge to edge, no card of its own.
// Its buttons are the app's own (WI-168, UX-7): 44px, 13px, as on every page.
// Tighter on a desktop since WI-174 (py-8 gap-5 before): its Start is on a laptop's first screen.
const CARD =
  'flex flex-col gap-4 border-y border-divider bg-primary-soft px-5 py-6 phone:gap-3 phone:px-4 phone:py-5';
// The day's one statement (WI-168, UX-4): 24px, 20 on a phone.
const TITLE = cn('m-0 mt-1 [overflow-wrap:anywhere]', STATEMENT);
const ROW = 'flex flex-wrap items-center gap-2';

/**
 * A goal whose planned time has passed with nothing recorded (WI-152). It never says time is
 * left: it offers what is still true. Done records it; a shorter session starts now on
 * the same goal; Move opens its day, start and length.
 */
export function PassedHero({
  block,
  goal,
  zone,
  practice = true,
}: {
  block: {
    id: string;
    title: string;
    plannedStart: Date;
    plannedEnd: Date;
    dsaProblemId: string | null;
  };
  /** The week's goal this block is an occurrence of, when it is the owner's own. */
  goal: WeekGoalView | null;
  zone: string;
  /** With Practice off (WI-153) a problem's goal is done here, not on its hidden page. */
  practice?: boolean;
}) {
  return (
    <section className={CARD} aria-label="Planned time has passed">
      <div>
        <p className={ui(EYEBROW, 'm-0 text-ink-2')}>
          Planned time has passed · {clockTime(block.plannedStart, zone)}–
          {clockTime(block.plannedEnd, zone)}
        </p>
        <h2 className={TITLE}>{block.title}</h2>
        <p className="m-0 text-ink-2">
          Nothing is recorded for it yet
          {goal?.progress
            ? ` · ${progressWords(goal.progress, goal.unit)} so far`
            : ''}
          .
        </p>
      </div>
      <div className={ROW}>
        {block.dsaProblemId && practice ? (
          <Link
            {...buttonProps({})}
            href={`/dsa/${block.dsaProblemId}?block=${block.id}`}
            prefetch={false}
          >
            <Check size={16} aria-hidden="true" /> Done
          </Link>
        ) : goal?.kind === 'own' && goal.progress ? (
          <FinishGoal
            goalId={goal.id}
            title={goal.title}
            requestId={randomUUID()}
            left={goal.progress.left}
            unit={goal.unit}
            label="Done"
            variant="primary"
          />
        ) : (
          <ActionForm
            action={executionAction}
            label={`Done: ${block.title}`}
            broadcast="blocks"
          >
            <input type="hidden" name="id" value={block.id} />
            <Button name="action" value="complete">
              <Check size={16} aria-hidden="true" /> Done
            </Button>
          </ActionForm>
        )}
        <Link
          {...buttonProps({ variant: 'secondary' })}
          href={`/focus?block=${block.id}&minutes=15`}
          prefetch={false}
        >
          Start a shorter session
        </Link>
        <PanelButton
          panel={`block:${block.id}`}
          focus="edit"
          {...buttonProps({ variant: 'secondary' })}
        >
          Move
        </PanelButton>
      </div>
    </section>
  );
}

/** A goal for today that has no time: Start is the one primary action, with Done and Move. */
export function GoalHero({
  goal,
  tomorrow,
}: {
  goal: WeekGoalView;
  tomorrow: string;
}) {
  const facts = [
    goal.source === 'Your own' ? null : goal.source,
    goal.progress ? progressWords(goal.progress, goal.unit) : null,
    goal.durationMinutes ? `${goal.durationMinutes} min` : null,
  ].filter(Boolean);
  return (
    <section className={CARD} aria-label="Next goal">
      <div>
        <p className={ui(EYEBROW, 'm-0 text-ink-2')}>For today · any time</p>
        <h2 className={TITLE}>{goal.title}</h2>
        <p className="m-0 text-ink-2">{facts.join(' · ')}</p>
      </div>
      <div className={ROW}>
        <StartGoal goalId={goal.id} title={goal.title} />
        <MoveGoal goalId={goal.id} title={goal.title} tomorrow={tomorrow} />
        {goal.kind === 'own' ? (
          <FinishGoal
            goalId={goal.id}
            title={goal.title}
            requestId={randomUUID()}
            left={goal.progress?.left}
            unit={goal.unit}
          />
        ) : (
          goal.href && (
            <Link
              {...buttonProps({ variant: 'secondary' })}
              href={goal.href}
              prefetch={false}
            >
              Open
            </Link>
          )
        )}
      </div>
    </section>
  );
}

/**
 * A quiet yesterday (goals planned, none recorded) keeps them one link from being let go
 * (WI-059), under the top of Today while no goal is ahead. A form, so never inside a `<p>`.
 */
function LetGoYesterday({ day }: { day: string }) {
  return (
    <ActionForm
      action={letGoDayAction}
      label="Let go of yesterday's goals"
      broadcast="blocks"
    >
      <input type="hidden" name="day" value={day} />
      <Button variant="link">Let go of yesterday&apos;s goals</Button>
    </ActionForm>
  );
}

/**
 * A day with nothing planned: Add a goal is the one primary action. Choosing from this week
 * and planning with Rumi sit beside it as the two other ways in.
 */
export function EmptyHero({
  weekOpen,
  rumi,
  quietDay = null,
}: {
  /** Yesterday, when its goals have no record and no decision. */
  quietDay?: string | null;
  /** This week's goals that are still open: they can be chosen for today. */
  weekOpen: number;
  /** Rumi can be asked (AI is configured). */
  rumi: boolean;
}) {
  return (
    <section className={CARD} aria-label="Nothing planned today">
      <div>
        <p className={ui(EYEBROW, 'm-0 text-ink-2')}>Today</p>
        <h2 className={TITLE}>Nothing planned for today.</h2>
        <p className="m-0 text-ink-2">One goal is enough to count.</p>
      </div>
      <div className={ROW}>
        <PanelButton
          panel="add-block"
          {...buttonProps({})}
          data-shortcut="add-block"
        >
          <Plus size={16} aria-hidden="true" /> Add a goal
        </PanelButton>
        {weekOpen > 0 && (
          <PanelButton
            panel="week-goals"
            {...buttonProps({ variant: 'secondary' })}
          >
            Choose from this week
          </PanelButton>
        )}
        {rumi && <PlanWithRumi />}
      </div>
      {quietDay && <LetGoYesterday day={quietDay} />}
    </section>
  );
}

/** Every goal of today has an answer. Said plainly; another goal is one press away. */
export function DoneHero({
  done,
  planned,
  weekOpen,
  quietDay = null,
}: {
  quietDay?: string | null;
  done: number;
  planned: number;
  weekOpen: number;
}) {
  return (
    <section className={CARD} aria-label="Today so far">
      <div>
        <p className={ui(EYEBROW, 'm-0 text-ink-2')}>Today</p>
        <h2 className={cn(TITLE, 'flex items-center gap-2.5')}>
          {/* WI-170: the day's finish said plainly, with the gold of a reached summit; the tick
              and its edge are the poster's dark shade in both themes (gold under cream text is
              unreadable in dark). */}
          {done === planned && (
            <span
              aria-hidden="true"
              className="grid size-8 shrink-0 place-items-center rounded-full border-2 border-[var(--poster-shade)] bg-gold text-[var(--poster-shade)] motion-safe:animate-[trail-found_1.8s_ease-out_both]"
            >
              <Check size={17} strokeWidth={3} />
            </span>
          )}
          <span>
            {done === planned
              ? planned === 1
                ? 'Today’s goal is done.'
                : `All ${planned} of today’s goals done.`
              : `${done} of ${plural(planned, 'goal')} done.`}
          </span>
        </h2>
      </div>
      <div className={ROW}>
        <PanelButton
          panel="add-block"
          {...buttonProps({ variant: 'secondary' })}
        >
          <Plus size={16} aria-hidden="true" /> Add a goal
        </PanelButton>
        {weekOpen > 0 && (
          <PanelButton
            panel="week-goals"
            {...buttonProps({ variant: 'secondary' })}
          >
            Choose from this week
          </PanelButton>
        )}
      </div>
      {quietDay && <LetGoYesterday day={quietDay} />}
    </section>
  );
}
