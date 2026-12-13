'use client';
import { Plus } from 'lucide-react';
import { sentenceStart } from '@/lib/copy';
import { ActionForm } from '@/components/action-form';
import { addLinkedGoalAction } from './actions';
import { LABEL } from '@/components/ui/classes';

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
      <p className={`m-0 mb-1.5 ${LABEL}`}>Next to study</p>
      <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
        {suggestions.map((s) => (
          <li key={s.target}>
            <ActionForm
              action={addLinkedGoalAction}
              label={`Add ${sentenceStart(s.title)} to this week`}
              broadcast="week"
            >
              <input type="hidden" name="target" value={s.target} />
              <input type="hidden" name="weekStart" value={weekStart} />
              <button
                className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-pill border border-dashed border-border bg-surface px-3 text-small font-semibold text-primary"
                title={s.source}
              >
                <Plus size={14} aria-hidden="true" />
                {sentenceStart(s.title)}
              </button>
            </ActionForm>
          </li>
        ))}
      </ul>
    </div>
  );
}
