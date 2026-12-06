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

/**
 * The Target at the top of Goal, as one line (2026-12-05): its name, the time left and Edit.
 * Home already shows it, and on a phone the week's goals need the room. It is the active one
 * by the same rule Today and Rumi use (`leadGoal`); a Target is optional.
 */
export function TargetLine({
  lead,
  today,
}: {
  lead: Goal | null;
  today: string;
}) {
  return (
    <section
      className="mb-4 flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-divider pb-3"
      aria-label="Your target"
    >
      <span className="text-[0.72rem] font-bold tracking-[0.1em] text-meta uppercase">
        Target
      </span>
      <span className="min-w-0 font-display text-[1.35rem] leading-tight [overflow-wrap:anywhere]">
        {lead ? lead.title : 'None yet'}
      </span>
      {lead && (
        <span className="text-[0.9rem] text-ink-2">
          <b className="text-ink">{targetLabel(day(lead), today)}</b>
          {day(lead) && <span> · {longDate(day(lead)!)}</span>}
        </span>
      )}
      <PanelButton
        panel="goals"
        focus={lead ? `goal-${lead.id}` : undefined}
        {...buttonProps(
          { variant: 'link' },
          'ml-auto text-[0.9rem] font-semibold',
        )}
      >
        {lead ? 'Edit' : 'Set a target'}
      </PanelButton>
    </section>
  );
}

/** The Targets, behind the line's Edit: the active one with its form, the others one line each. */
export function TargetsPanel({
  goals,
  leadId = null,
  chosenId = null,
}: {
  goals: Goal[];
  /** The active Target; the others can be made active here. */
  leadId?: string | null;
  chosenId?: string | null;
}) {
  const active = goals.filter((g) => g.status === 'ACTIVE');
  const rest = goals.filter((g) => g.status !== 'ACTIVE');
  const lead = active.find((g) => g.id === leadId) ?? active[0];
  const others = active.filter((g) => g !== lead);
  return (
    <SidePanel id="goals" title="Targets">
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
          <GoalForm goal={lead} />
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
          <h3>Your other targets</h3>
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
          label="Add target"
          draft="goal:new"
          defaultOpen={!active.length}
        >
          <GoalForm compact />
        </Disclosure>
      </div>
      {rest.length > 0 && (
        <div className={PANEL_SECTION} data-ui="panel-section">
          <h3>Other targets</h3>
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
