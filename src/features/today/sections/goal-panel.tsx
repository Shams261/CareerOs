import { ConfirmDelete } from '@/components/confirm-delete';
import { deleteGoalAction } from '@/features/deletes/actions';
import { GoalForm } from '@/features/roadmap/forms';
import { SidePanel } from '../panels';
import type { TodayView } from '../page-data';
import { PANEL_DANGER } from '@/components/ui/classes';

/** The goal on Today (WI-060): set or edit the nearest active goal in a modal. */
export function GoalPanel({ v }: { v: TodayView }) {
  const { nearestGoal } = v;
  return (
    <SidePanel
      id="goal"
      title={nearestGoal ? 'Edit target' : 'Set a target'}
      variant="modal"
    >
      {/* A new goal is the short form; editing shows status, so it can be marked done. */}
      <GoalForm goal={nearestGoal ?? undefined} compact={!nearestGoal} />
      {nearestGoal && (
        <div className={PANEL_DANGER}>
          <ConfirmDelete
            action={deleteGoalAction}
            id={nearestGoal.id}
            label="Delete target"
            question={`Delete the target ${nearestGoal.title}? Its roadmaps, routines and goals stay, no longer linked to it.`}
          />
        </div>
      )}
    </SidePanel>
  );
}
