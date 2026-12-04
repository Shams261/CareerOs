'use client';
import { Plus } from 'lucide-react';
import { ActionForm } from '@/components/action-form';
import { FormMore } from '@/components/form-more';
import { Button } from '@/components/ui/button';
import { addLinkedGoalAction, addWeekGoalAction } from './actions';

export type GoalSuggestion = {
  /** "problem:<id>" or "lesson:<id>". */
  target: string;
  title: string;
  /** Where it comes from: "Practice", or the roadmap's title. */
  source: string;
};

/**
 * Add a goal to this week (WI-152): the owner's own words, or the next thing from Practice or
 * a roadmap in one press. Seven at most; the form steps aside when the week is full.
 */
export function AddWeekGoal({
  weekStart,
  room,
  suggestions,
}: {
  weekStart: string;
  /** How many more goals the week takes. */
  room: number;
  suggestions: GoalSuggestion[];
}) {
  if (room <= 0)
    return (
      <p className="m-0 text-[0.9rem] text-meta">
        7 goals chosen. Finish or remove one to add another.
      </p>
    );
  return (
    <div className="flex flex-col gap-3">
      <ActionForm
        action={addWeekGoalAction}
        label="Add a goal for this week"
        resetOnSuccess
        broadcast="week"
        draft={`week-goal:${weekStart}`}
        className="flex flex-col gap-3"
      >
        <input type="hidden" name="weekStart" value={weekStart} />
        <div className="flex flex-wrap items-end gap-2">
          <label className="m-0 min-w-0 flex-1 basis-64">
            <span className="sr-only">A goal for this week</span>
            <input
              name="title"
              required
              maxLength={160}
              placeholder="A goal for this week, in your own words"
            />
          </label>
          <Button variant="secondary">Add goal</Button>
        </div>
        <FormMore label="More: how many">
          <div className="grid grid-cols-2 gap-3 phone:grid-cols-1">
            <label>
              How many?
              <input
                type="number"
                name="target"
                min={1}
                max={1000}
                inputMode="numeric"
                placeholder="5"
              />
            </label>
            <label>
              Of what
              <input name="targetUnit" maxLength={40} placeholder="questions" />
            </label>
          </div>
        </FormMore>
      </ActionForm>
      {suggestions.length > 0 && (
        <div>
          <p className="m-0 mb-1.5 text-[0.72rem] font-bold uppercase tracking-[0.1em] text-meta">
            Next from your roadmaps
          </p>
          <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
            {suggestions.map((s) => (
              <li key={s.target}>
                <ActionForm
                  action={addLinkedGoalAction}
                  label={`Add ${s.title} to this week`}
                  broadcast="week"
                >
                  <input type="hidden" name="target" value={s.target} />
                  <input type="hidden" name="weekStart" value={weekStart} />
                  <button
                    className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-pill border border-dashed border-border bg-surface px-3 text-[0.88rem] font-semibold text-primary"
                    title={s.source}
                  >
                    <Plus size={14} aria-hidden="true" />
                    {s.title}
                  </button>
                </ActionForm>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** "Add to this week" on a problem or a roadmap item's own page. */
export function AddToWeek({
  target,
  title,
  problem = false,
}: {
  target: string;
  title: string;
  /** A problem offers both ways it can be fulfilled. */
  problem?: boolean;
}) {
  return (
    <ActionForm
      action={addLinkedGoalAction}
      label={`Add ${title} to this week`}
      toast
    >
      <input type="hidden" name="target" value={target} />
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" name="independent" value="false">
          Add to this week
        </Button>
        {problem && (
          <Button variant="link" name="independent" value="true">
            …to solve on my own
          </Button>
        )}
      </div>
    </ActionForm>
  );
}
