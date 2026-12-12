'use client';
import { ActionForm } from '@/components/action-form';
import { FormMore } from '@/components/form-more';
import { Button } from '@/components/ui/button';
import { TimeField } from '@/components/time-field';
import { addGoalAction } from './actions';
import { ACTIONS, CHECK } from '@/components/ui/classes';
import { KIND_LIST } from '@/features/schedule/kinds';

const LENGTHS = [15, 25, 45, 60] as const;
/** A chip that is a native radio: its look follows `:checked`, so a restored draft shows it. */
const CHIP =
  'm-0 flex min-h-10 cursor-pointer items-center rounded-pill border border-border bg-surface px-3.5 text-[0.92rem] font-medium text-ink-2 has-[:checked]:border-primary has-[:checked]:bg-primary-soft has-[:checked]:text-primary has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-primary';

/**
 * "Add a goal" (WI-152, ADR-036). A title is enough: no target, no roadmap, no kind, no
 * number and no time are asked for. With a time the goal is on the day's plan; without one it
 * waits on that day until it is started or done. "Add and start" begins it at once.
 *
 * Every field is a native control, so a draft restores the title, the kind and the length
 * together (the earlier block form kept its kind and length in component state and lost them).
 */
export function AddGoalForm({
  day,
  today,
  room,
  days,
}: {
  day: string;
  today: string;
  /** This week's list still has room (seven at most). */
  room: boolean;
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
      <div className="grid grid-cols-[minmax(0,10rem)_minmax(0,1fr)] items-start gap-4 phone:grid-cols-1">
        <label>
          Start time{' '}
          {!past && <span className="font-normal text-meta">(optional)</span>}
          <TimeField name="startLocal" required={past} />
        </label>
        <fieldset className="m-0 flex flex-wrap gap-2 border-0 p-0">
          <legend className="mb-1.5 p-0 text-[0.9rem] text-ink-2">
            Length
          </legend>
          {LENGTHS.map((m) => (
            <label key={m} className={CHIP}>
              <input
                type="radio"
                className="sr-only"
                name="durationMinutes"
                value={m}
                defaultChecked={m === 25}
              />
              {m} min
            </label>
          ))}
        </fieldset>
      </div>
      <FormMore label="More: how many, kind">
        <div className="grid grid-cols-2 gap-3 phone:grid-cols-1">
          <label>
            How many? <span className="font-normal text-meta">(optional)</span>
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
        <label>
          Kind <span className="font-normal text-meta">(optional)</span>
          <input
            name="category"
            maxLength={60}
            list={KIND_LIST}
            placeholder="Study, reading, exercise…"
          />
        </label>
      </FormMore>
      <input type="hidden" name="listed" value="false" />
      {!past && (
        <label className={CHECK} data-ui="check">
          <input
            type="checkbox"
            name="listed"
            value="true"
            defaultChecked={room}
            disabled={!room}
          />
          {room
            ? 'One of this week’s goals'
            : 'This week already has 7 goals: this one is for the day only'}
        </label>
      )}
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
