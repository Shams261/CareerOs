'use client';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { TimeField } from '@/components/time-field';
import { addGoalAction } from './actions';
import { ACTIONS } from '@/components/ui/classes';

/**
 * "Add a goal" (WI-152, ADR-036). Since WI-178 (the owner's asks of 2026-12-14, "the form is
 * too long") it is the goal and, if wanted, its time: nothing else. Every goal is one of the
 * week's, so there is no box to tick and no limit; a goal takes 25 minutes when it is given a
 * time. With a time the goal is on the day's plan; without one it waits on that day until it
 * is started or done. "Add and start" begins it at once.
 */
export function AddGoalForm({
  day,
  today,
  days,
}: {
  day: string;
  today: string;
  /** Goal offers the days left in the week; Today adds to its own day. */
  days?: { day: string; label: string }[];
}) {
  // A past day takes a goal at the time it was for; it is not one of a week's goals.
  const past = day < today;
  return (
    <ActionForm
      action={addGoalAction}
      label="Add a goal"
      className="flex flex-col gap-4"
      resetOnSuccess
      closePanelOnSuccess
      broadcast="blocks"
      draft={`goal:${day}`}
    >
      {days && days.length > 1 ? (
        <label>
          Day
          <select name="day" defaultValue={day}>
            {days.map((d) => (
              <option key={d.day} value={d.day}>
                {d.label}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <input type="hidden" name="day" value={day} />
      )}
      {/* The owner chose the time; the day's list shows both when two overlap. */}
      <input type="hidden" name="allowOverlap" value="on" />
      <label>
        What is the goal?
        <input
          name="title"
          required
          maxLength={160}
          autoFocus
          placeholder="Finish five maths questions, read chapter 4…"
        />
      </label>
      <label className="max-w-48">
        Start time{' '}
        {!past && <span className="font-normal text-meta">(optional)</span>}
        <TimeField name="startLocal" required={past} />
      </label>
      <input type="hidden" name="durationMinutes" value="25" />
      <div className={ACTIONS} data-ui="actions">
        <Button>Add goal</Button>
        {day === today && (
          <Button variant="secondary" name="start" value="1">
            Add and start
          </Button>
        )}
      </div>
    </ActionForm>
  );
}
