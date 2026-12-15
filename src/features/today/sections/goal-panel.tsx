import { ConfirmDelete } from '@/components/confirm-delete';
import { deleteGoalAction } from '@/features/deletes/actions';
import { GoalForm } from '@/features/roadmap/forms';
import { SidePanel } from '../panels';
import type { TodayView } from '../page-data';
import { PANEL_DANGER } from '@/components/ui/classes';

/**
 * The goals on Today (WI-060; two since WI-178): the long-term goal in a modal, set or edited;
 * the short-term one has its own panel (`ShortGoalPanel`).
 */
export function GoalPanel({ v }: { v: TodayView }) {
  const { nearestGoal } = v;
  return (
    <SidePanel
      id="goal"
      title={nearestGoal ? 'Long-term goal' : 'Set a long-term goal'}
      variant="modal"
    >
      {/* A new goal is the short form; editing shows status, so it can be marked done. */}
      <GoalForm
        goal={nearestGoal ?? undefined}
        compact={!nearestGoal}
        horizon="long"
      />
      {nearestGoal && (
        <div className={PANEL_DANGER}>
          <ConfirmDelete
            action={deleteGoalAction}
            id={nearestGoal.id}
            label="Delete long-term goal"
            question={`Delete the long-term goal ${nearestGoal.title}? Its roadmaps, routines and goals stay, no longer linked to it.`}
          />
        </div>
      )}
    </SidePanel>
  );
}
