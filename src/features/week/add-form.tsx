'use client';
import { Plus } from 'lucide-react';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { addLinkedGoalAction } from './actions';

export type GoalSuggestion = {
  /** "problem:<id>" or "lesson:<id>". */
  target: string;
  title: string;
  /** Where it comes from: "Practice", or the roadmap's title. */
  source: string;
};

/** The next item of each roadmap, one press from being one of this week's goals. */
export function WeekSuggestions({
  weekStart,
  suggestions,
}: {
  weekStart: string;
  suggestions: GoalSuggestion[];
}) {
  return (
    <div className="mt-2">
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
