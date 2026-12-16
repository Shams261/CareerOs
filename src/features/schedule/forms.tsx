import type { ReactNode } from 'react';
import Link from 'next/link';
import { Check } from 'lucide-react';
import { ActionForm } from '@/components/action-form';
import { FormMore } from '@/components/form-more';
import { TemplateChips } from './template-chips';
import { LengthFields, QuickBlockFields } from './quick-fields';
import { OverlapCheck } from './overlap-check';
import { LOG_LENGTHS, logDefaults } from './log-time';
import type { RoutineTemplate } from './templates';
import { KIND_LIST } from './kinds';
import {
  blockAction,
  routineAction,
  executionAction,
  manualAction,
  reviewAction,
} from './actions';
import type {
  RoutineBlock,
  TimeBlock,
  DailyCheckIn,
} from '@/generated/prisma/client';
import { formatInTimeZone } from 'date-fns-tz';
import { hhmm } from '@/lib/time';
import { Button } from '@/components/ui/button';
import { TimeField } from '@/components/time-field';
import {
  SecondaryActions,
  SkipStep,
} from '@/features/execution/secondary-actions';
import { buttonProps } from '@/components/ui/button-class';
import {
  ACTIONS,
  CHECK,
  FORM_GRID,
  ui,
  REVIEW_FORM,
} from '@/components/ui/classes';

/** A score as a row of small squares; the chosen one filled teal, Clear grey. */
const RATING_STEP =
  'look:relative look:inline-flex look:min-h-11 look:min-w-11 look:cursor-pointer look:items-center look:justify-center look:rounded-[10px] look:border look:border-border look:bg-surface-2 look:px-3 look:py-0 look:font-semibold look:has-[input:checked]:border-primary look:has-[input:checked]:bg-primary look:has-[input:checked]:text-on-brand look:has-[input:focus-visible]:[outline:3px_solid_var(--focus)] look:has-[input:focus-visible]:[outline-offset:2px] look:[&_input]:absolute look:[&_input]:h-px look:[&_input]:opacity-0';
const RATING_CLEAR = ui(
  RATING_STEP,
  'look:font-medium look:text-ink-2 look:has-[input:checked]:border-border look:has-[input:checked]:bg-subtle look:has-[input:checked]:text-ink',
);
/** A goal's form: its fields close together. */
const BLOCK_FORM = 'look:[&>[data-ui~=form-grid]]:mb-0.5 look:[&>label]:mb-0.5';
export type GoalOption = { id: string; title: string };
const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/**
 * The page's one kind list (WI-153): the owner's own kinds first, then general ones
 * (`kindSuggestions`). Every Kind and Category field on the page points to it.
 */
export function CategoryOptions({ kinds }: { kinds: string[] }) {
  return (
    <datalist id={KIND_LIST}>
      {kinds.map((c) => (
        <option key={c} value={c} />
      ))}
    </datalist>
  );
}
export function BlockForm({
  day,
  zone,
  goals,
  block,
  kinds,
  defaultStart = '09:00',
  defaultEnd = '10:00',
}: {
  day: string;
  zone: string;
  goals: GoalOption[];
  block?: TimeBlock;
  /** The kinds offered as chips (WI-153), the owner's own first. */
  kinds?: string[];
  /** A new block's times; Today passes the next free quarter hour (WI-066). */
  defaultStart?: string;
  defaultEnd?: string;
}) {
  // One short form for adding and editing (WI-068): title, kind, start, length and a note.
  // A new block is only that (WI-070); Edit keeps the goal, priority and dates under More, and
  // the overlap box appears only when Save refuses an overlap.
  const local = (d: Date, pattern: string) =>
    formatInTimeZone(d, zone, pattern);
  return (
    <ActionForm
      action={blockAction}
      label={block ? 'Edit this day only' : 'Add a goal'}
      resetOnSuccess={!block}
      broadcast="blocks"
      closeOnSuccess
      draft={block ? undefined : `block:${day}`}
      className={`block-form ${BLOCK_FORM}`}
    >
      <input type="hidden" name="id" value={block?.id ?? ''} />
      <input
        type="hidden"
        name="version"
        value={block?.updatedAt.toISOString() ?? ''}
      />
      {/* Reschedule shows the day at once, beside the start and the length (WI-152), and
          says when only this one day of a routine changes. */}
      {block?.routineKey && (
        <p className="m-0 mb-3 rounded-md border border-border bg-surface-2 px-3 py-2 text-row-2 text-ink-2">
          This changes <b className="text-ink">this day only</b>. The routine
          and its other days stay as they are.
        </p>
      )}
      {block && (
        <>
          <input
            type="hidden"
            name="wasDay"
            value={local(block.plannedStart, 'yyyy-MM-dd')}
          />
          <input
            type="hidden"
            name="wasEndDay"
            value={local(block.plannedEnd, 'yyyy-MM-dd')}
          />
          <label>
            Day
            <input
              required
              type="date"
              name="day"
              defaultValue={local(block.plannedStart, 'yyyy-MM-dd')}
            />
          </label>
        </>
      )}
      <QuickBlockFields
        defaultTitle={block?.title}
        defaultKind={block?.category}
        kinds={kinds}
        defaultStart={block ? hhmm(block.plannedStart, zone) : defaultStart}
        defaultEnd={block ? hhmm(block.plannedEnd, zone) : defaultEnd}
        defaultNote={block?.description ?? ''}
      />
      {/* A new block takes the day it is added on, normal priority and no goal (WI-070). */}
      {!block && (
        <>
          <input type="hidden" name="day" value={day} />
          <input type="hidden" name="endDay" value={day} />
          <input type="hidden" name="priority" value={2} />
          <input type="hidden" name="goalId" value="" />
        </>
      )}
      {block && (
        <FormMore label="More: target, priority, the day it ends">
          <div className={FORM_GRID} data-ui="form-grid">
            <label>
              Target
              <select name="goalId" defaultValue={block?.goalId ?? ''}>
                <option value="">No target</option>
                {goals.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.title}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Priority
              <select name="priority" defaultValue={block?.priority ?? 2}>
                <option value={1}>High</option>
                <option value={2}>Normal</option>
                <option value={3}>Low</option>
              </select>
            </label>
            <label>
              Ends on
              <input
                required
                type="date"
                name="endDay"
                defaultValue={
                  block ? local(block.plannedEnd, 'yyyy-MM-dd') : day
                }
              />
            </label>
          </div>
        </FormMore>
      )}
      <OverlapCheck />
      <Button className="mt-3">{block ? 'Save' : 'Add goal'}</Button>
    </ActionForm>
  );
}
/** `compact` is the first-run form: title, category, days and time only. */
export function RoutineForm({
  routine,
  goals,
  compact = false,
  templates = [],
}: {
  routine?: RoutineBlock;
  goals: GoalOption[];
  compact?: boolean;
  /** Template chips for a new routine (WI-059); they only fill the form. */
  templates?: RoutineTemplate[];
}) {
  // The short form: title, days and time. Everything else sits behind More and opens by
  // itself when an existing routine uses any of it.
  const moreOpen =
    !!routine &&
    (!!routine.description ||
      !!routine.goalId ||
      routine.priority !== 2 ||
      !routine.enabled);
  return (
    <ActionForm
      action={routineAction}
      label={routine ? `Edit routine ${routine.title}` : 'Add routine'}
      resetOnSuccess={!routine}
      draft={routine ? undefined : 'routine:new'}
    >
      <input type="hidden" name="id" value={routine?.id ?? ''} />
      <input
        type="hidden"
        name="version"
        value={routine?.updatedAt.toISOString() ?? ''}
      />
      {!routine && <TemplateChips templates={templates} />}
      <label>
        Title
        <input
          name="title"
          required
          maxLength={160}
          defaultValue={routine?.title}
          placeholder="Morning study"
        />
      </label>
      <fieldset>
        <legend>Repeat on</legend>
        <div className="look:flex look:flex-wrap look:gap-[15px] look:phone:gap-2 grid grid-cols-7 gap-x-2 gap-y-0 phone:grid-cols-4 [&>label]:mb-0 [&>label]:gap-1.5">
          {[1, 2, 3, 4, 5, 6, 0].map((d) => (
            <label className={CHECK} data-ui="check" key={d}>
              <input
                type="checkbox"
                name="weekdays"
                value={d}
                defaultChecked={
                  routine?.weekdays.includes(d) ?? [1, 2, 3, 4, 5].includes(d)
                }
              />
              {WEEKDAY[d]}
            </label>
          ))}
        </div>
      </fieldset>
      <div className={FORM_GRID} data-ui="form-grid">
        <label>
          Start time
          <TimeField
            required
            name="startLocal"
            defaultValue={routine?.startLocal ?? '09:00'}
          />
        </label>
        <label>
          End time
          <TimeField
            required
            name="endLocal"
            defaultValue={routine?.endLocal ?? '10:00'}
          />
        </label>
      </div>
      {routine && (
        <label>
          Apply changes to
          <select name="scope" defaultValue="template">
            <option value="template">From next week</option>
            <option value="future">This week too (preview first)</option>
          </select>
        </label>
      )}
      <FormMore
        label="More: category, target, priority, notes"
        defaultOpen={moreOpen}
      >
        <div className={FORM_GRID} data-ui="form-grid">
          <label>
            Category
            <input
              name="category"
              required
              maxLength={80}
              list={KIND_LIST}
              defaultValue={routine?.category ?? 'Other'}
            />
          </label>
          <label>
            Target
            <select name="goalId" defaultValue={routine?.goalId ?? ''}>
              <option value="">No target</option>
              {goals.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.title}
                </option>
              ))}
            </select>
          </label>
          <label>
            Priority
            <select name="priority" defaultValue={routine?.priority ?? 2}>
              <option value={1}>High</option>
              <option value={2}>Normal</option>
              <option value={3}>Low</option>
            </select>
          </label>
        </div>
        <label>
          Notes
          <textarea
            name="description"
            maxLength={1000}
            defaultValue={routine?.description ?? ''}
          />
        </label>
        {compact ? (
          <input type="hidden" name="enabled" value="on" />
        ) : (
          <label className={CHECK} data-ui="check">
            <input
              type="checkbox"
              name="enabled"
              defaultChecked={routine?.enabled ?? true}
            />{' '}
            Active
          </label>
        )}
        <label className={CHECK} data-ui="check">
          <input type="checkbox" name="allowOverlap" /> Allow overlap with other
          routines or goals
        </label>
      </FormMore>
      <div className={ACTIONS} data-ui="actions">
        <Button>{routine ? 'Save routine' : 'Add routine'}</Button>
      </div>
    </ActionForm>
  );
}
/**
 * `canStart` is false for any day but today: sessions are recorded against the present.
 * Only the block happening now (`current`) or a running one gets the primary button;
 * every other Start is secondary. A running block offers Stop and Complete only.
 * `launcher` labels the primary action "Start session" / "Stop session"; `hideStart`
 * keeps an agenda row from duplicating the launcher's control; `more` puts the secondary
 * actions behind a labelled More button at every width (the agenda rows).
 */
export function ExecutionControls({
  block,
  canStart = true,
  current = false,
  launcher = false,
  hideStart = false,
  more = false,
  primaryOnly = false,
  canDelete = false,
  resume = false,
  keepDone = false,
  doneLocked = false,
  extra = null,
}: {
  block: TimeBlock;
  canStart?: boolean;
  /** The block happening now: its Start answers the S shortcut. */
  current?: boolean;
  launcher?: boolean;
  hideStart?: boolean;
  more?: boolean;
  /** Only the primary Start or Stop; the row keeps the secondary actions. */
  primaryOnly?: boolean;
  /** Delete in the row's menu (WI-066): a block with no recorded time. */
  canDelete?: boolean;
  /** Paused (WI-067): recorded time and no running session; Start reads Resume. */
  resume?: boolean;
  /**
   * Done stays done (WI-156): the goal this time finished was finished on an earlier day, or
   * its week ended, so the server refuses Not done and the row does not offer it.
   */
  keepDone?: boolean;
  /** More entries for the row's menu (Add time, Details), before its own. */
  extra?: ReactNode;
  /**
   * Done is not open yet (WI-180): its time is still to come and no work was recorded on it, or
   * it is a later day's. The server refuses it too; here it is simply not offered.
   */
  doneLocked?: boolean;
}) {
  const deleteButton = canDelete ? (
    <Button
      variant="secondary"
      tone="danger"
      size={more ? 'small' : undefined}
      name="action"
      value="delete"
    >
      Remove<span className="sr-only">: {block.title}</span>
    </Button>
  ) : null;
  const running = block.status === 'IN_PROGRESS';
  return (
    // A row's result (Deleted, Skipped, Cancelled, with Undo) shows above the list, since the
    // row itself may go (WI-066).
    <ActionForm
      action={executionAction}
      broadcast={more || launcher ? 'blocks' : undefined}
      toast={launcher}
    >
      <input type="hidden" name="id" value={block.id} />
      <div className={ACTIONS} data-ui="actions">
        {['PLANNED', 'IN_PROGRESS'].includes(block.status) ? (
          <>
            {(canStart || running) &&
              !hideStart &&
              !(more && !current) &&
              (running ? (
                launcher ? (
                  // The launcher's running session finishes with Complete first (WI-060).
                  <>
                    <Link
                      {...buttonProps({ variant: 'secondary' })}
                      href="/focus"
                      prefetch={false}
                    >
                      Focus<span className="sr-only">: {block.title}</span>
                    </Link>
                    <button
                      {...buttonProps({ variant: 'secondary' })}
                      name="action"
                      value="stop"
                    >
                      Pause<span className="sr-only">: {block.title}</span>
                    </button>
                    {/* Done once its time is over (WI-182); till then the launcher says when
                        and offers Adjust time. */}
                    {!doneLocked && (
                      <button
                        {...buttonProps({})}
                        name="action"
                        value="complete"
                      >
                        <Check size={16} aria-hidden="true" />
                        Done<span className="sr-only">: {block.title}</span>
                      </button>
                    )}
                  </>
                ) : (
                  <button {...buttonProps({})} name="action" value="stop">
                    Pause<span className="sr-only">: {block.title}</span>
                  </button>
                )
              ) : (
                // Start begins the session and opens Focus already running (WI-066); a paused
                // block Resumes, and the launcher offers Complete beside it (WI-067).
                <>
                  <button
                    {...buttonProps(
                      current
                        ? {}
                        : {
                            variant: 'secondary',
                            size: more ? 'small' : undefined,
                          },
                    )}
                    name="action"
                    value="focus"
                    data-shortcut={current ? 'start' : undefined}
                  >
                    {resume ? 'Resume' : 'Start'}
                    <span className="sr-only">: {block.title}</span>
                  </button>
                  {/* Start, Done, Move in that order on every goal (2026-12-05). */}
                  {launcher && !doneLocked && (
                    <button
                      {...buttonProps({ variant: 'secondary' })}
                      name="action"
                      value="complete"
                    >
                      <Check size={16} aria-hidden="true" />
                      Done<span className="sr-only">: {block.title}</span>
                    </button>
                  )}
                </>
              ))}
            {!primaryOnly && (
              <SecondaryActions title={block.title} always={more}>
                {extra}
                {more && !current && canStart && !hideStart && !running && (
                  <button
                    {...buttonProps({ variant: 'secondary', size: 'small' })}
                    name="action"
                    value="focus"
                  >
                    {resume ? 'Resume' : 'Start'}
                    <span className="sr-only">: {block.title}</span>
                  </button>
                )}
                {!doneLocked && (
                  <Button
                    variant="secondary"
                    size={more ? 'small' : undefined}
                    name="action"
                    value="complete"
                  >
                    Done<span className="sr-only">: {block.title}</span>
                  </Button>
                )}
                {!running && (
                  <>
                    <SkipStep title={block.title} small={more} />
                    {deleteButton}
                  </>
                )}
              </SecondaryActions>
            )}
          </>
        ) : more ? (
          (!keepDone || deleteButton) && (
            <SecondaryActions title={block.title} always>
              {!keepDone && (
                <Button
                  variant="secondary"
                  size="small"
                  name="action"
                  value="reset"
                >
                  Not done<span className="sr-only">: {block.title}</span>
                </Button>
              )}
              {deleteButton}
            </SecondaryActions>
          )
        ) : (
          !keepDone && (
            <Button variant="secondary" name="action" value="reset">
              Not done<span className="sr-only">: {block.title}</span>
            </Button>
          )
        )}
      </div>
    </ActionForm>
  );
}
/**
 * A routine's or a planned goal's row on Goal (WI-178, the owner's ask of 2026-12-14: "why does
 * a goal open Home?"): the same three as every goal there, Start (today), Done and ⋯ (Skip,
 * Remove), so nothing on Goal sends the owner to another page. A done row keeps Not done in ⋯
 * unless the server would refuse it (`keepDone`).
 */
export function GoalRowControls({
  block,
  canStart,
  canDelete,
  keepDone = false,
  doneAt = null,
}: {
  block: TimeBlock;
  canStart: boolean;
  canDelete: boolean;
  keepDone?: boolean;
  /** Done is not open yet (WI-182): when it opens, said in its place ("at 10:40 PM"). */
  doneAt?: string | null;
}) {
  const open = ['PLANNED', 'IN_PROGRESS'].includes(block.status);
  const running = block.status === 'IN_PROGRESS';
  const remove = canDelete ? (
    <Button
      variant="secondary"
      tone="danger"
      size="small"
      name="action"
      value="delete"
    >
      Remove<span className="sr-only">: {block.title}</span>
    </Button>
  ) : null;
  return (
    <ActionForm action={executionAction} broadcast="blocks">
      <input type="hidden" name="id" value={block.id} />
      <div className="flex items-center gap-2">
        {open && canStart && !running && (
          <button
            {...buttonProps({ size: 'small' })}
            name="action"
            value="focus"
          >
            Start<span className="sr-only">: {block.title}</span>
          </button>
        )}
        {open && doneAt && (
          <span className="text-row-2 whitespace-nowrap text-meta">
            Done {doneAt}
          </span>
        )}
        {open && !doneAt && (
          <button
            {...buttonProps({ variant: 'secondary', size: 'small' })}
            name="action"
            value="complete"
          >
            <Check size={14} aria-hidden="true" /> Done
            <span className="sr-only">: {block.title}</span>
          </button>
        )}
        {open && !running ? (
          <SecondaryActions title={block.title} always>
            <SkipStep title={block.title} small />
            {remove}
          </SecondaryActions>
        ) : (
          !open &&
          (!keepDone || remove) && (
            <SecondaryActions title={block.title} always>
              {!keepDone && (
                <Button
                  variant="secondary"
                  size="small"
                  name="action"
                  value="reset"
                >
                  Not done<span className="sr-only">: {block.title}</span>
                </Button>
              )}
              {remove}
            </SecondaryActions>
          )
        )}
      </div>
    </ActionForm>
  );
}
export function ManualSessionForm({
  block,
  zone,
  day,
  now = new Date(),
}: {
  block: TimeBlock;
  zone: string;
  day: string;
  now?: Date;
}) {
  // Log time in one row (WI-067): when it started and how long; the dates and a note sit
  // under More. Its first answer never ends in the future (WI-068): the block's slot once it
  // is over, else the time up to now, as long as the block, which Save accepts.
  const range = logDefaults(block, now);
  const at = (d: Date, pattern: string) => formatInTimeZone(d, zone, pattern);
  return (
    <ActionForm action={manualAction} label={`Log time for ${block.title}`}>
      <input type="hidden" name="id" value={block.id} />
      <LengthFields
        startName="startLocal"
        endName="endLocal"
        startLabel="Started at"
        endLabel="Ended at"
        defaultStart={hhmm(range.start, zone)}
        defaultEnd={hhmm(range.end, zone)}
        lengths={LOG_LENGTHS}
      />
      <FormMore label="More: another day, a note">
        <div className={FORM_GRID} data-ui="form-grid">
          <label>
            Started on
            <input
              name="day"
              type="date"
              required
              defaultValue={at(range.start, 'yyyy-MM-dd') || day}
            />
          </label>
          <label>
            Ended on
            <input
              name="endDay"
              type="date"
              required
              defaultValue={at(range.end, 'yyyy-MM-dd') || day}
            />
          </label>
        </div>
        <label>
          Notes
          <textarea name="notes" maxLength={1000} />
        </label>
      </FormMore>
      {/* A planned block with time on it still asks for a decision (WI-098); one press
          can give both (WI-151). */}
      {block.status === 'PLANNED' ? (
        <div className={ui(ACTIONS, 'mt-3')} data-ui="actions">
          <Button name="done" value="1">
            Save time and mark done
          </Button>
          <Button variant="secondary">Save time</Button>
        </div>
      ) : (
        <Button className="mt-3">Save time</Button>
      )}
    </ActionForm>
  );
}
export function ReviewForm({
  day,
  review,
}: {
  day: string;
  review?: DailyCheckIn | null;
}) {
  return (
    <ActionForm
      action={reviewAction}
      label="Daily review"
      className={REVIEW_FORM}
      draft={`daily-review:${day}`}
      broadcast="review"
      closeOnSuccess
    >
      <input type="hidden" name="day" value={day} />
      <fieldset className="look:m-0 look:border-0 look:p-0 look:[&_legend]:mb-1.5 look:[&_legend]:font-medium">
        <legend>Overall day (optional)</legend>
        <div className="look:flex look:flex-wrap look:gap-1.5">
          {[1, 2, 3, 4, 5].map((n) => (
            <label className={RATING_STEP} key={n}>
              <input
                type="radio"
                name="rating"
                value={n}
                defaultChecked={review?.rating === n}
              />
              <span>{n}</span>
            </label>
          ))}
          <label className={RATING_CLEAR}>
            <input
              type="radio"
              name="rating"
              value=""
              defaultChecked={!review?.rating}
            />
            <span>No rating</span>
          </label>
        </div>
      </fieldset>
      <label>
        What went well? (optional)
        <textarea
          name="notes"
          rows={3}
          maxLength={1000}
          defaultValue={review?.notes ?? ''}
        />
      </label>
      <FormMore
        label="More: blocker, carry to tomorrow"
        defaultOpen={!!(review?.blocker || review?.carryForward)}
      >
        <label>
          Main blocker (optional)
          <input
            name="blocker"
            maxLength={500}
            defaultValue={review?.blocker ?? ''}
          />
        </label>
        <label>
          Carry to tomorrow (optional)
          <input
            name="carryForward"
            maxLength={500}
            defaultValue={review?.carryForward ?? ''}
          />
        </label>
      </FormMore>
      <Button className="mt-3">
        {review ? 'Save review' : 'Save and close the day'}
      </Button>
    </ActionForm>
  );
}
