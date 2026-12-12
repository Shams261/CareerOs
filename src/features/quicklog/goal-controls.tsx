'use client';
import { useState } from 'react';
import { Check, Play } from 'lucide-react';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { TimeField } from '@/components/time-field';
import {
  finishGoalAction,
  moveGoalAction,
  scheduleGoalAction,
  startGoalAction,
} from './actions';

/**
 * The same three actions on every goal (WI-152): Start, Done and Move. A problem's or a
 * lesson's goal starts as its problem or lesson does; the owner's own goal starts its
 * occurrence for today. Each is one form, so a refusal shows where it was pressed.
 */
export function StartGoal({
  goalId,
  title,
  minutes,
  variant = 'primary',
  small = false,
  label = 'Start',
}: {
  goalId: string;
  title: string;
  /** A shorter session than the goal's own length. */
  minutes?: number;
  variant?: 'primary' | 'secondary';
  small?: boolean;
  label?: string;
}) {
  return (
    <ActionForm action={startGoalAction} label={`Start ${title}`} toast>
      <input type="hidden" name="goalId" value={goalId} />
      {minutes && <input type="hidden" name="minutes" value={minutes} />}
      {/* The name says which goal: a page can hold several Starts. */}
      <Button
        variant={variant}
        size={small ? 'small' : undefined}
        aria-label={`${label}: ${title}`}
      >
        <Play size={small ? 13 : 15} aria-hidden="true" /> {label}
      </Button>
    </ActionForm>
  );
}

/**
 * Done. One press for a goal with no number. A counted goal counts one more with each press
 * ("+1 done"), so two of five are two presses and the rest stays open.
 */
export function FinishGoal({
  goalId,
  title,
  requestId,
  left,
  unit,
  label = 'Done',
  variant = 'secondary',
  small = false,
  broadcast = 'blocks',
}: {
  goalId: string;
  title: string;
  requestId: string;
  /** Units still to do, for a counted goal. */
  left?: number;
  unit?: string | null;
  label?: string;
  variant?: 'primary' | 'secondary';
  small?: boolean;
  broadcast?: string;
}) {
  // Each saved submission draws a new id: a retry is deduplicated, a new entry never is.
  const [round, setRound] = useState({ n: 0, id: requestId });
  return (
    <ActionForm
      key={round.n}
      action={finishGoalAction}
      label={`Done: ${title}`}
      broadcast={broadcast}
      onSettled={(result) => {
        if (result.ok)
          setRound((r) => ({ n: r.n + 1, id: crypto.randomUUID() }));
      }}
    >
      <input type="hidden" name="goalId" value={goalId} />
      <input type="hidden" name="requestId" value={round.id} />
      <input type="hidden" name="unit" value={unit ?? ''} />
      {/* A counted goal moves one at a time (2026-12-05): one press, no field to read. */}
      {left ? <input type="hidden" name="count" value="1" /> : null}
      <Button
        variant={variant}
        size={small ? 'small' : undefined}
        aria-label={`${left ? '+1 done' : label}: ${title}`}
      >
        {/* One Done everywhere (WI-168, UX-7): the tick before the word. */}
        {left ? (
          '+1 done'
        ) : (
          <>
            <Check size={small ? 14 : 16} aria-hidden="true" /> {label}
          </>
        )}
      </Button>
    </ActionForm>
  );
}

/** Move to another day: tomorrow unless another day is picked. What was done today stays. */
export function MoveGoal({
  goalId,
  title,
  tomorrow,
  small = false,
  broadcast = 'blocks',
}: {
  goalId: string;
  title: string;
  /** The owner's tomorrow (YYYY-MM-DD). */
  tomorrow: string;
  small?: boolean;
  broadcast?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <ActionForm
      action={moveGoalAction}
      label={`Move ${title}`}
      broadcast={broadcast}
    >
      <input type="hidden" name="goalId" value={goalId} />
      {open ? (
        <div className="flex flex-wrap items-center gap-2">
          <label className="m-0">
            <span className="sr-only">Move to</span>
            <input
              type="date"
              name="day"
              required
              min={tomorrow}
              defaultValue={tomorrow}
              className="h-10 min-h-10 rounded-md px-2"
            />
          </label>
          <Button variant="secondary" size={small ? 'small' : undefined}>
            Move
          </Button>
          <Button type="button" variant="link" onClick={() => setOpen(false)}>
            Keep
          </Button>
        </div>
      ) : (
        <Button
          type="button"
          variant="secondary"
          size={small ? 'small' : undefined}
          onClick={() => setOpen(true)}
          aria-expanded={false}
          aria-label={`Move: ${title}`}
        >
          Move
        </Button>
      )}
    </ActionForm>
  );
}

/** "Add to a day": a day of the goal's week, and a time when the owner has one. */
export function ScheduleGoal({
  goalId,
  title,
  days,
  defaultDay,
  small = true,
  broadcast = 'week',
}: {
  goalId: string;
  title: string;
  /** The days it can go on: today to the week's Sunday, with their labels. */
  days: { day: string; label: string }[];
  defaultDay: string;
  small?: boolean;
  broadcast?: string;
}) {
  const [open, setOpen] = useState(false);
  if (!days.length) return null;
  return (
    <ActionForm
      action={scheduleGoalAction}
      label={`Add ${title} to a day`}
      broadcast={broadcast}
      onSuccess={() => setOpen(false)}
    >
      <input type="hidden" name="goalId" value={goalId} />
      <input type="hidden" name="allowOverlap" value="on" />
      {open ? (
        <div className="flex flex-wrap items-center gap-2">
          <label className="m-0">
            <span className="sr-only">Day</span>
            <select
              name="day"
              defaultValue={defaultDay}
              className="h-10 min-h-10 rounded-md px-2"
            >
              {days.map((d) => (
                <option key={d.day} value={d.day}>
                  {d.label}
                </option>
              ))}
            </select>
          </label>
          <label className="m-0">
            <span className="sr-only">Start time (optional)</span>
            <TimeField
              name="startLocal"
              className="h-10 min-h-10 rounded-md px-2"
              aria-label="Start time (optional)"
            />
          </label>
          <Button variant="secondary" size="small">
            Add
          </Button>
          <Button type="button" variant="link" onClick={() => setOpen(false)}>
            Keep
          </Button>
        </div>
      ) : (
        <Button
          type="button"
          variant="secondary"
          size={small ? 'small' : undefined}
          onClick={() => setOpen(true)}
          aria-expanded={false}
        >
          Add to a day<span className="sr-only">: {title}</span>
        </Button>
      )}
    </ActionForm>
  );
}
