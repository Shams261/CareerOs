import type { ReactNode } from 'react';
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

const day = (g: { targetDate: Date | null }) =>
  g.targetDate?.toISOString().slice(0, 10) ?? null;
const STATUS = {
  ACTIVE: 'Active',
  PAUSED: 'Paused',
  COMPLETED: 'Completed',
  ARCHIVED: 'Archived',
} as const;

/**
 * The Target at the top of Goal (WI-152, ADR-036): the active one, by the same rule Today and
 * Rumi use (`leadGoal`), with the owner's other active Targets one press from being chosen.
 * A Target is optional: without one the week and the day are planned all the same.
 */
export function TargetCard({
  goals,
  lead,
  chosenId,
  today,
  pose = null,
}: {
  /** The picture beside the Target; the page passes Rumi's. */
  pose?: ReactNode;
  goals: Goal[];
  lead: Goal | null;
  /** The Target the owner chose; null when the nearest upcoming one leads. */
  chosenId: string | null;
  today: string;
}) {
  const others = goals.filter(
    (g) => g.status === 'ACTIVE' && g.id !== lead?.id,
  );
  return (
    <section
      className="card mb-4 flex flex-col gap-3 p-5"
      aria-labelledby="target-heading"
    >
      <div className="flex flex-wrap items-center gap-4">
        {pose}
        <div className="min-w-0 flex-1 basis-56">
          <p className="eyebrow m-0">Your target</p>
          <h2
            id="target-heading"
            className="m-0 font-display text-[1.7rem] leading-[1.1] [overflow-wrap:anywhere]"
          >
            {lead ? lead.title : 'No target yet'}
          </h2>
          <p className="m-0 mt-1 text-ink-2">
            {lead ? (
              <>
                <b className="text-ink">{targetLabel(day(lead), today)}</b>
                {day(lead) && <span> · {longDate(day(lead)!)}</span>}
                {lead.targetRole && <span> · {lead.targetRole}</span>}
              </>
            ) : (
              'A target is optional: a date to work toward. This week and today work without one.'
            )}
          </p>
        </div>
        <PanelButton
          panel="goals"
          focus={lead ? `goal-${lead.id}` : undefined}
          className="button secondary"
        >
          {lead ? 'Edit target' : 'Set a target'}
        </PanelButton>
      </div>
      {(others.length > 0 || (chosenId && lead?.id === chosenId)) && (
        <ul className="m-0 flex list-none flex-col gap-1 border-t border-divider p-0 pt-3">
          {chosenId && lead?.id === chosenId && (
            <li className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.9rem] text-ink-2">
              <span>You chose this target.</span>
              <ActionForm
                action={activeTargetAction}
                label="Use the nearest target"
              >
                <input type="hidden" name="id" value="" />
                <Button variant="link">Use the nearest one instead</Button>
              </ActionForm>
            </li>
          )}
          {others.map((g) => (
            <li
              key={g.id}
              className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.9rem]"
            >
              <span className="min-w-0 [overflow-wrap:anywhere]">
                <b>{g.title}</b>{' '}
                <span className="text-meta">
                  · {targetLabel(day(g), today)}
                </span>
              </span>
              <ActionForm
                action={activeTargetAction}
                label={`Make ${g.title} the active target`}
              >
                <input type="hidden" name="id" value={g.id} />
                <Button variant="link">
                  Make active<span className="sr-only">: {g.title}</span>
                </Button>
              </ActionForm>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Every Target with its form, behind the card's Edit (the Roadmap page held it until WI-152). */
export function TargetsPanel({ goals }: { goals: Goal[] }) {
  const active = goals.filter((g) => g.status === 'ACTIVE');
  const rest = goals.filter((g) => g.status !== 'ACTIVE');
  return (
    <SidePanel id="goals" title="Targets">
      {active.map((g) => (
        <div className="panel-section" key={g.id}>
          <h3 data-panel-focus={`goal-${g.id}`} tabIndex={-1}>
            {g.title}
          </h3>
          <GoalForm goal={g} />
          <div className="panel-danger">
            <ConfirmDelete
              action={deleteGoalAction}
              id={g.id}
              label="Delete target"
              question={`Delete the target ${g.title}? Its roadmaps, routines and goals stay, no longer linked to it.`}
            />
          </div>
        </div>
      ))}
      <div className="panel-section">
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
        <div className="panel-section">
          <h3>Other targets</h3>
          {rest.map((g) => (
            <div
              className="flex items-start justify-between gap-3 border-t border-divider py-2"
              key={g.id}
            >
              <div>
                <strong>{g.title}</strong>
                <p className="muted">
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
