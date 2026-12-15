import { FormMore } from '@/components/form-more';
import { ActionForm } from '@/components/action-form';
import { TargetDateField } from '@/features/goals/target-date';
import type { Goal, Roadmap } from '@/generated/prisma/client';
import {
  DEFAULT_PROMPT_TEMPLATE,
  scenarioLines,
  type Scenario,
} from './domain';
import { bulkItemsAction, goalAction, roadmapAction } from './actions';
import { Button } from '@/components/ui/button';
import { CHECK, DSA_FORM, FORM_GRID } from '@/components/ui/classes';

/** General first (WI-153), then the coding and job ones; free text all the same. */
const GOAL_CATEGORIES = [
  'Personal',
  'Study',
  'Fitness',
  'Career',
  'Other',
  'DSA',
  'System design',
  'Technical',
];
/** A Target's category when none is chosen. */
const GOAL_CATEGORY = 'Personal';

/** `compact` is the first-run form: a title and a target date. */
export function GoalForm({
  goal,
  compact = false,
  horizon,
}: {
  goal?: Goal;
  compact?: boolean;
  /** From Home and Goal (WI-178): the long-term or the short-term goal. */
  horizon?: 'long' | 'short';
}) {
  const target = goal?.targetDate?.toISOString().slice(0, 10) ?? '';
  const name =
    horizon === 'short'
      ? 'Short-term goal'
      : horizon === 'long'
        ? 'Long-term goal'
        : 'Target';
  return (
    <ActionForm
      action={goalAction}
      label={
        goal
          ? `Edit ${name.toLowerCase()} ${goal.title}`
          : `Add ${name.toLowerCase()}`
      }
      className={DSA_FORM}
      resetOnSuccess={!goal}
      draft={goal ? undefined : 'goal:new'}
    >
      <input type="hidden" name="id" value={goal?.id ?? ''} />
      {horizon && <input type="hidden" name="horizon" value={horizon} />}
      <div className={FORM_GRID} data-ui="form-grid">
        {/* The goal's own words take the full width (WI-066). */}
        <label className="col-span-full">
          {name}
          <input
            name="title"
            required
            maxLength={160}
            defaultValue={goal?.title}
            placeholder={
              horizon === 'short'
                ? 'Finish arrays and strings, send ten applications…'
                : 'Run a half marathon, pass the final exam…'
            }
          />
        </label>
        <TargetDateField defaultValue={target} />
      </div>
      {/* The name and the date come first (2026-12-05): anyone can fill those two. What only
          a job search needs, and how the target is kept, sit behind More and still submit. */}
      <FormMore label="More: role, category, status, why">
        <div className={FORM_GRID} data-ui="form-grid">
          <label>
            Target role (optional)
            <input
              name="targetRole"
              maxLength={120}
              defaultValue={goal?.targetRole ?? ''}
              placeholder="Nurse, designer, engineer…"
            />
          </label>
          {/* A quick target skips the category (WI-064); it keeps its own or "Personal". */}
          {compact ? (
            <input
              type="hidden"
              name="category"
              value={goal?.category ?? GOAL_CATEGORY}
            />
          ) : (
            <label>
              Category
              <input
                name="category"
                required
                maxLength={80}
                list="goal-categories"
                defaultValue={goal?.category ?? GOAL_CATEGORY}
              />
            </label>
          )}
          {!compact && (
            <>
              <label>
                Status
                <select name="status" defaultValue={goal?.status ?? 'ACTIVE'}>
                  <option value="ACTIVE">Active</option>
                  <option value="PAUSED">Paused</option>
                  <option value="COMPLETED">Completed</option>
                  <option value="ARCHIVED">Archived</option>
                </select>
              </label>
              <label>
                Priority
                <select name="priority" defaultValue={goal?.priority ?? 2}>
                  <option value={1}>High</option>
                  <option value={2}>Normal</option>
                  <option value={3}>Low</option>
                </select>
              </label>
            </>
          )}
        </div>
        {!compact && (
          <label>
            Why it matters
            <textarea
              name="description"
              maxLength={1000}
              defaultValue={goal?.description ?? ''}
            />
          </label>
        )}
      </FormMore>
      <datalist id="goal-categories">
        {GOAL_CATEGORIES.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
      <Button>
        {goal
          ? `Save ${name.toLowerCase()}`
          : horizon
            ? `Set ${name.toLowerCase()}`
            : 'Add target'}
      </Button>
    </ActionForm>
  );
}

/**
 * A roadmap's own form (WI-159, Y): its title, a description and "Revise items after Done"
 * (ADR-040). Everything else waits under Advanced: the Target, the study prompt's template and
 * its scenarios with their syntax, Study AI and Archived; it still submits.
 */
export function RoadmapForm({
  roadmap,
  goals,
}: {
  roadmap?: Roadmap;
  goals: { id: string; title: string }[];
}) {
  return (
    <ActionForm
      action={roadmapAction}
      label={roadmap ? `Edit roadmap ${roadmap.title}` : 'New roadmap'}
      className={DSA_FORM}
      resetOnSuccess={!roadmap}
      draft={roadmap ? undefined : 'roadmap:new'}
    >
      <input type="hidden" name="id" value={roadmap?.id ?? ''} />
      <label>
        Title
        <input
          name="title"
          required
          maxLength={160}
          defaultValue={roadmap?.title}
          placeholder="Technical interview roadmap"
          readOnly={roadmap?.curriculum}
        />
      </label>
      <label>
        Description
        <textarea
          name="description"
          maxLength={1000}
          rows={2}
          defaultValue={roadmap?.description ?? ''}
        />
      </label>
      <label className={CHECK} data-ui="check">
        <input
          type="checkbox"
          name="revisionOn"
          defaultChecked={roadmap?.revisionOn ?? false}
        />
        Revise items after Done
      </label>
      <FormMore label="Advanced">
        {/* A default roadmap belongs to no goal (WI-064). */}
        {!roadmap?.curriculum && (
          <label>
            Target
            <select name="goalId" defaultValue={roadmap?.goalId ?? ''}>
              <option value="">No target</option>
              {goals.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.title}
                </option>
              ))}
            </select>
          </label>
        )}
        {roadmap && (
          <>
            <label>
              Study prompt template (empty = built-in; placeholders{' '}
              {
                '{{topic}} {{section}} {{scope}} {{checkpoint}} {{priority}} {{references}} {{notes}} {{scenario}} {{extra}}'
              }
              )
              <textarea
                name="promptTemplate"
                rows={8}
                maxLength={20000}
                defaultValue={roadmap.promptTemplate ?? ''}
                placeholder={DEFAULT_PROMPT_TEMPLATE.slice(0, 160) + '…'}
              />
            </label>
            <label>
              Scenarios, one per line as <code>id | Name | instruction</code>{' '}
              (empty = built-in). The first is the item&rsquo;s &ldquo;Copy the
              study prompt&rdquo;; three more are offered beside it.
              <textarea
                name="scenarios"
                rows={5}
                maxLength={20000}
                defaultValue={scenarioLines(
                  (roadmap.scenarios as Scenario[] | null) ?? [],
                )}
                placeholder="start | Start or continue | Teach this topic directly…"
              />
            </label>
            <label className={CHECK} data-ui="check">
              <input
                type="checkbox"
                name="studyAi"
                defaultChecked={roadmap.studyAi}
              />
              Study AI: allow Quiz me on this roadmap&rsquo;s items
            </label>
            <label className={CHECK} data-ui="check">
              <input
                type="checkbox"
                name="archived"
                defaultChecked={!!roadmap.archivedAt}
              />
              Archived
            </label>
          </>
        )}
      </FormMore>
      <Button>{roadmap ? 'Save roadmap' : 'Create roadmap'}</Button>
    </ActionForm>
  );
}

/**
 * Paste an outline: one item per line. A line that starts or ends with ? is a question (the
 * syntax still works; since WI-159 the form shows no hint for it).
 */
export function BulkItemsForm({
  roadmapId,
  sections,
  section,
}: {
  roadmapId: string;
  sections: string[];
  section?: string;
}) {
  return (
    <ActionForm
      action={bulkItemsAction}
      label="Add items"
      className={DSA_FORM}
      resetOnSuccess
      draft={`items:${roadmapId}`}
    >
      <input type="hidden" name="roadmapId" value={roadmapId} />
      <label>
        Part
        <input
          name="section"
          required
          maxLength={120}
          list={`sections-${roadmapId}`}
          defaultValue={section ?? ''}
          placeholder="Building blocks"
        />
      </label>
      <datalist id={`sections-${roadmapId}`}>
        {sections.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
      <label>
        Items, one per line
        <textarea
          name="lines"
          required
          rows={6}
          maxLength={20000}
          placeholder={
            'Consistent hashing\n? Design a URL shortener\nCAP theorem'
          }
        />
      </label>
      <Button>Add items</Button>
    </ActionForm>
  );
}
