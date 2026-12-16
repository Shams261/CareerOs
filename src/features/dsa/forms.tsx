'use client';
import { ActionForm } from '@/components/action-form';
import { FormMore } from '@/components/form-more';
import { closePanel } from '@/components/side-panel';
import { topicAction, problemAction } from './actions';
import type { DsaTopic, DsaProblem } from '@/generated/prisma/client';
import type { ActionState } from '@/lib/action-state';
import { Button } from '@/components/ui/button';
import {
  CHECK,
  DSA_FORM,
  FORM_GRID,
  MUTED,
  ui,
  CHIPS,
  CHIP_CHOICE,
} from '@/components/ui/classes';
/** `compact` is the first-run form: a name, saved as the current topic. */
export function TopicForm({
  topic,
  currentId,
  compact = false,
  curriculum = false,
}: {
  topic?: DsaTopic;
  currentId?: string;
  compact?: boolean;
  /**
   * A pattern of the curriculum (WI-154): the manifest finds it by its name, so the name is
   * not offered; status and order still are.
   */
  curriculum?: boolean;
}) {
  if (compact)
    return (
      <ActionForm action={topicAction} label="Add pattern" className={DSA_FORM}>
        <input type="hidden" name="id" value="" />
        <input type="hidden" name="description" value="" />
        <input type="hidden" name="status" value="LEARNING" />
        <input type="hidden" name="ordering" value="0" />
        <input type="hidden" name="current" value="on" />
        <label>
          Pattern
          <input name="name" required maxLength={100} placeholder="Arrays" />
        </label>
        <Button>Add pattern</Button>
      </ActionForm>
    );
  return (
    <ActionForm
      action={topicAction}
      label={topic ? `Edit pattern ${topic.name}` : 'Add pattern'}
      className={DSA_FORM}
      resetOnSuccess={!topic}
    >
      <input type="hidden" name="id" value={topic?.id ?? ''} />
      {topic && curriculum ? (
        <input type="hidden" name="name" value={topic.name} />
      ) : (
        <label>
          Name
          <input
            name="name"
            required
            maxLength={100}
            defaultValue={topic?.name}
          />
        </label>
      )}
      <label>
        Description
        <textarea
          name="description"
          maxLength={1000}
          defaultValue={topic?.description ?? ''}
        />
      </label>
      <label>
        Status
        <select name="status" defaultValue={topic?.status ?? 'LEARNING'}>
          <option value="NOT_STARTED">Not started</option>
          <option value="LEARNING">Learning</option>
          <option value="NEEDS_REVISION">Revising</option>
          <option value="INTERVIEW_READY">Interview ready</option>
          <option value="COMPLETED">Completed</option>
          <option value="PAUSED">Paused</option>
        </select>
      </label>
      <label>
        Display order
        <input
          name="ordering"
          type="number"
          min="0"
          max="10000"
          defaultValue={topic?.ordering ?? 0}
        />
      </label>
      <label className={CHECK} data-ui="check">
        <input
          name="current"
          type="checkbox"
          defaultChecked={!!topic && currentId === topic.id}
        />
        Current topic
      </label>
      <Button>{topic ? 'Save pattern' : 'Add pattern'}</Button>
    </ActionForm>
  );
}
const LEVELS = [
  ['EASY', 'Easy'],
  ['MEDIUM', 'Medium'],
  ['HARD', 'Hard'],
] as const;
/**
 * Add or edit a problem (WI-093, the shape of Add a block): the title and the pattern on one
 * line (no pattern chosen for a new one, WI-155), the difficulty as chips, and the platform, the link and the notes under More. Opened
 * in a modal, it closes the modal once saved (`inPanel`).
 */
export function ProblemForm({
  problem,
  topics,
  phase,
  inPanel = false,
}: {
  problem?: DsaProblem;
  /** The patterns a problem can go under, named as Practice names them (WI-155). */
  topics: DsaTopic[];
  /** The phase a new problem starts in: the open one, or none (WI-147). */
  phase?: string;
  inPanel?: boolean;
}) {
  return (
    <ActionForm
      action={problemAction}
      label={problem ? 'Edit problem' : 'Add problem'}
      className={DSA_FORM}
      resetOnSuccess={!problem}
      onSuccess={inPanel ? closePanel : undefined}
    >
      <input type="hidden" name="id" value={problem?.id ?? ''} />
      <div className={ui(FORM_GRID, 'mt-0')} data-ui="form-grid">
        <label>
          Title
          <input
            name="title"
            required
            maxLength={200}
            defaultValue={problem?.title}
            autoFocus={inPanel}
          />
        </label>
        <label>
          Pattern
          <select name="topicId" required defaultValue={problem?.topicId ?? ''}>
            <option value="" disabled>
              Choose a pattern
            </option>
            {topics.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <fieldset className={ui(CHIPS, 'mx-0 mt-0.5 mb-3.5')}>
        <legend>Difficulty</legend>
        {LEVELS.map(([value, label]) => (
          <label key={value} className={CHIP_CHOICE}>
            <input
              type="radio"
              name="difficulty"
              value={value}
              defaultChecked={(problem?.difficulty ?? 'MEDIUM') === value}
            />
            {label}
          </label>
        ))}
      </fieldset>
      <label>
        Phase
        <select name="phase" defaultValue={problem?.phase ?? phase ?? ''}>
          <option value="">Not classified</option>
          <option value="ESSENTIALS">Essentials</option>
          <option value="VARIATIONS">Variations</option>
          <option value="ADVANCED">Advanced</option>
        </select>
      </label>
      <FormMore defaultOpen={!!problem}>
        <label>
          Platform <span className={MUTED}>(optional)</span>
          <input
            name="platform"
            maxLength={80}
            placeholder="LeetCode, HackerRank, a book…"
            defaultValue={problem?.platform}
          />
        </label>
        <label>
          Problem URL <span className={MUTED}>(optional)</span>
          <input
            name="problemUrl"
            type="url"
            defaultValue={problem?.problemUrl}
          />
        </label>
      </FormMore>
      <Button disabled={!topics.length}>
        {problem ? 'Save problem' : 'Add problem'}
      </Button>
      {!topics.length && <p className={MUTED}>Add a topic first.</p>}
    </ActionForm>
  );
}
/** Delete, asked once in a modal (WI-093); one from the curriculum is hidden instead. */
export function RemoveProblemForm({
  action,
  id,
  label,
  question,
}: {
  action: (state: ActionState, form: FormData) => Promise<ActionState>;
  id: string;
  label: string;
  question: string;
}) {
  return (
    <ActionForm
      action={action}
      label={label}
      className={DSA_FORM}
      onSuccess={closePanel}
    >
      <input type="hidden" name="id" value={id} />
      <p>{question}</p>
      <Button variant="destructive">{label}</Button>
    </ActionForm>
  );
}
