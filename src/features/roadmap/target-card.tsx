import { shortDate } from '@/lib/time';
import type { Goal } from '@/generated/prisma/client';
import { ActionForm } from '@/components/action-form';
import { ConfirmDelete } from '@/components/confirm-delete';
import { Disclosure } from '@/components/disclosure';
import { PanelButton, SidePanel } from '@/components/side-panel';
import { Button } from '@/components/ui/button';
import { longDate } from '@/lib/time';
import { activeTargetAction } from '@/features/goals/actions';
import { deleteGoalAction } from '@/features/deletes/actions';
import { targetLabel } from './domain';
import { GoalForm } from './forms';
import { buttonProps } from '@/components/ui/button-class';
import {
  MUTED,
  PANEL_DANGER,
  PANEL_SECTION,
  ui,
} from '@/components/ui/classes';
import { cn } from '@/lib/utils';

const day = (g: { targetDate: Date | null }) =>
  g.targetDate?.toISOString().slice(0, 10) ?? null;
const STATUS = {
  ACTIVE: 'Active',
  PAUSED: 'Paused',
  COMPLETED: 'Completed',
  ARCHIVED: 'Archived',
} as const;

/** One of the two goals, centred (WI-178): its horizon, its name, the time left and its button. */
function HorizonRow({
  label,
  goal,
  today,
  panel,
  focus,
  empty,
  big = false,
}: {
  label: string;
  goal: Goal | null;
  today: string;
  panel: string;
  focus?: string;
  empty: string;
  /** The long-term goal reads larger than the short-term one. */
  big?: boolean;
}) {
  return (
    <div className="flex flex-col items-center gap-1 text-center">
      <span className="text-label font-bold tracking-[0.1em] text-meta uppercase">
        {label}
      </span>
      {goal && (
        <span
          className={cn(
            'min-w-0 font-display leading-tight font-semibold [overflow-wrap:anywhere]',
            big
              ? 'text-[30px] phone:text-[25px]'
              : 'text-[21px] phone:text-[19px]',
          )}
        >
          {goal.title}
        </span>
      )}
      <span className="flex flex-wrap items-baseline justify-center gap-x-2 text-row-2 text-ink-2">
        {goal && (
          <span>
            <b className="text-ink">{targetLabel(day(goal), today)}</b>
            {day(goal) && <span> · {longDate(day(goal)!)}</span>}
          </span>
        )}
        <PanelButton
          panel={panel}
          focus={focus}
          {...buttonProps({ variant: 'link' }, 'text-small font-semibold')}
        >
          {goal ? 'Edit' : empty}
        </PanelButton>
      </span>
    </div>
  );
}

/**
 * The two goals at the top of Goal (WI-178, the owner's asks of 2026-12-14: "no Target; a
 * long-term goal and a short-term goal", in the middle of the screen, the long-term one
 * larger): each its name, the time left and Edit. The long-term one is the active Target by
 * the rule Today and Rumi use (`leadGoal`).
 */
export function TargetLine({
  lead,
  short = null,
  today,
}: {
  lead: Goal | null;
  short?: Goal | null;
  today: string;
}) {
  return (
    <section
      className="mb-4 flex flex-col items-center gap-4 border-b border-divider pb-5"
      aria-label="Your goals"
    >
      <HorizonRow
        label="Long-term goal"
        goal={lead}
        today={today}
        panel="goals"
        focus={lead ? `goal-${lead.id}` : undefined}
        empty="Set a long-term goal"
        big
      />
      <HorizonRow
        label="Short-term goal"
        goal={short}
        today={today}
        panel="short-goal"
        empty="Set a short-term goal"
      />
    </section>
  );
}

/** The short-term goal's own panel (WI-178): its form, and Delete once it is set. */
export function ShortGoalPanel({ short }: { short: Goal | null }) {
  return (
    <SidePanel
      id="short-goal"
      title={short ? 'Short-term goal' : 'Set a short-term goal'}
      variant="modal"
    >
      <GoalForm goal={short ?? undefined} compact={!short} horizon="short" />
      {short && (
        <div className={PANEL_DANGER}>
          <ConfirmDelete
            action={deleteGoalAction}
            id={short.id}
            label="Delete short-term goal"
            question={`Delete the short-term goal ${short.title}? Its roadmaps, routines and goals stay, no longer linked to it.`}
          />
        </div>
      )}
    </SidePanel>
  );
}

/** The Targets, behind the line's Edit: the active one with its form, the others one line each. */
export function TargetsPanel({
  goals,
  leadId = null,
  chosenId = null,
  shortId = null,
}: {
  goals: Goal[];
  /** The active Target; the others can be made active here. */
  leadId?: string | null;
  chosenId?: string | null;
  /** The short-term goal (WI-178) has its own panel and is not listed here. */
  shortId?: string | null;
}) {
  const active = goals.filter((g) => g.status === 'ACTIVE' && g.id !== shortId);
  const rest = goals.filter((g) => g.status !== 'ACTIVE');
  const lead = active.find((g) => g.id === leadId) ?? active[0];
  const others = active.filter((g) => g !== lead);
  return (
    <SidePanel id="goals" title="Long-term goals">
      {/* One Target is the active one and has its form open; the others are one line each
          (2026-12-05: four full forms stood one under another). */}
      {lead && (
        <div className={PANEL_SECTION} data-ui="panel-section">
          <h3 data-panel-focus={`goal-${lead.id}`} tabIndex={-1}>
            {lead.title}
          </h3>
          {chosenId === lead.id && (
            <ActionForm
              action={activeTargetAction}
              label="Use the nearest target"
            >
              <input type="hidden" name="id" value="" />
              <Button variant="link">
                You chose this target. Use the nearest one instead
              </Button>
            </ActionForm>
          )}
          <GoalForm goal={lead} horizon="long" />
          <div className={PANEL_DANGER}>
            <ConfirmDelete
              action={deleteGoalAction}
              id={lead.id}
              label="Delete target"
              question={`Delete the target ${lead.title}? Its roadmaps, routines and goals stay, no longer linked to it.`}
            />
          </div>
        </div>
      )}
      {others.length > 0 && (
        <div className={PANEL_SECTION} data-ui="panel-section">
          <h3>Your other long-term goals</h3>
          {others.map((g) => (
            <div
              className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-3 gap-y-1 border-t border-divider py-2.5 first-of-type:border-t-0 [&>[data-ui~=disclosure]]:contents [&_[data-ui~=disclosure-panel]]:col-span-full"
              key={g.id}
            >
              <div className="min-w-0">
                <strong
                  data-panel-focus={`goal-${g.id}`}
                  tabIndex={-1}
                  className="[overflow-wrap:anywhere]"
                >
                  {g.title}
                </strong>
                {g.targetDate && (
                  <p className={ui(MUTED, 'm-0')}>
                    {shortDate(g.targetDate.toISOString().slice(0, 10))}
                  </p>
                )}
              </div>
              <ActionForm
                action={activeTargetAction}
                label={`Make ${g.title} the active target`}
              >
                <input type="hidden" name="id" value={g.id} />
                <Button variant="link">
                  Make active<span className="sr-only">: {g.title}</span>
                </Button>
              </ActionForm>
              <Disclosure
                variant="link"
                label="Edit"
                srLabel={`Edit target ${g.title}`}
              >
                <GoalForm goal={g} />
                <div className={PANEL_DANGER}>
                  <ConfirmDelete
                    action={deleteGoalAction}
                    id={g.id}
                    label="Delete target"
                    question={`Delete the target ${g.title}? Its roadmaps, routines and goals stay, no longer linked to it.`}
                  />
                </div>
              </Disclosure>
            </div>
          ))}
        </div>
      )}
      <div className={PANEL_SECTION} data-ui="panel-section">
        <Disclosure
          variant="link"
          label="Add a long-term goal"
          draft="goal:new"
          defaultOpen={!active.length}
        >
          <GoalForm compact horizon="long" />
        </Disclosure>
      </div>
      {rest.length > 0 && (
        <div className={PANEL_SECTION} data-ui="panel-section">
          <h3>Finished and paused goals</h3>
          {rest.map((g) => (
            <div
              className="flex items-start justify-between gap-3 border-t border-divider py-2"
              key={g.id}
            >
              <div>
                <strong>{g.title}</strong>
                <p className={MUTED}>
                  {STATUS[g.status]} · {g.category}
                </p>
              </div>
              <Disclosure
                variant="link"
                label="Edit"
                srLabel={`Edit target ${g.title}`}
              >
                <GoalForm goal={g} />
                <ConfirmDelete
                  action={deleteGoalAction}
                  id={g.id}
                  label="Delete target"
                  question={`Delete the target ${g.title}?`}
                />
              </Disclosure>
            </div>
          ))}
        </div>
      )}
    </SidePanel>
  );
}
