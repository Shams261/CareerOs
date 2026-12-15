'use client';
import { ActionForm } from '@/components/action-form';
import { FormMore } from '@/components/form-more';
import { Button } from '@/components/ui/button';
import { TimeField } from '@/components/time-field';
import { addBoardGoalAction } from './actions';

/**
 * The one way to add a goal on the Goal page (2026-12-05): what it is, the day it is for
 * ("Any day" first) and Add. A time and a count sit behind one link. It is the page's only
 * primary button, so an empty week needs no screen of its own.
 */
export function GoalAddBar({
  weekStart,
  days,
  room,
  week,
  quiet = false,
}: {
  /** "this week", or the week shown by its dates ("7 – 13 Dec"). */
  week: string;
  weekStart: string;
  /** The days still open in the week shown, with their labels. */
  days: { day: string; label: string }[];
  /** The week's list still has room (seven at most). */
  room: boolean;
  /**
   * Add is a secondary button (WI-157): on Progress's Close the week card the page's one
   * primary action is closing the week.
   */
  quiet?: boolean;
}) {
  return (
    <ActionForm
      action={addBoardGoalAction}
      label="Add a goal"
      resetOnSuccess
      broadcast="week"
      draft={`board-goal:${weekStart}`}
      className="flex flex-col gap-2"
    >
      <input type="hidden" name="weekStart" value={weekStart} />
      <input type="hidden" name="allowOverlap" value="on" />
      <input type="hidden" name="listed" value={room ? 'true' : 'false'} />
      <div className="flex flex-wrap items-center gap-2">
        <label className="m-0 min-w-0 flex-1 basis-56">
          <span className="sr-only">A goal for {week}</span>
          <input
            name="title"
            required
            maxLength={160}
            placeholder={`Add a goal for ${week}`}
            data-shortcut="add-block"
            className="mt-0"
          />
        </label>
        <label className="m-0">
          <span className="sr-only">Day</span>
          <select name="day" defaultValue="" className="mt-0 min-h-11">
            {/* With the seven chosen, a new goal is for one day only. */}
            {room && <option value="">Any day</option>}
            {days.map((d) => (
              <option key={d.day} value={d.day}>
                {d.label}
              </option>
            ))}
          </select>
        </label>
        {/* Where the goal goes, said on the button (WI-178, the owner's ask of 2026-12-14). */}
        <Button variant={quiet ? 'secondary' : 'primary'} className="min-h-11">
          {room ? 'Add to the week’s goals' : 'Add for the day'}
        </Button>
      </div>
      <FormMore label="Add a time or a count (optional)">
        <div className="grid grid-cols-3 gap-3 phone:grid-cols-1">
          <label>
            Start time
            <TimeField name="startLocal" />
          </label>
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
  );
}
