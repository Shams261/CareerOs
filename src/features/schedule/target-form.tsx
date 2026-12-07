'use client';
import { useState } from 'react';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { closePanel } from '@/components/side-panel';
import { blockAction } from './actions';
import { OverlapCheck } from './overlap-check';
import { QuickBlockFields } from './quick-fields';
import { BLOCK_FORM } from './forms';

/**
 * Schedule a problem or a lesson (WI-147): the plan's own Add a block form with the title and
 * the kind filled in and the day chosen here. It saves through the same action as every block,
 * so overlaps, Undo, reminders and the calendar behave as they always do; the block only
 * remembers what it is for (`target`).
 */
export function ScheduleTargetForm({
  target,
  title,
  day,
  kind = 'DSA',
  defaultStart = '09:00',
  defaultEnd = '10:00',
}: {
  /** "problem:<id>" or "lesson:<id>". */
  target: string;
  title: string;
  /** The owner's today, the first day offered. */
  day: string;
  /** The block's kind as the form opens; the owner may change it. */
  kind?: string;
  defaultStart?: string;
  defaultEnd?: string;
}) {
  const [on, setOn] = useState(day);
  return (
    <ActionForm
      action={blockAction}
      label="Schedule"
      className={`block-form ${BLOCK_FORM}`}
      onSuccess={closePanel}
    >
      <input type="hidden" name="id" value="" />
      <input type="hidden" name="version" value="" />
      <input type="hidden" name="target" value={target} />
      <input type="hidden" name="priority" value={2} />
      <input type="hidden" name="goalId" value="" />
      <input type="hidden" name="endDay" value={on} />
      <label>
        Day
        <input
          required
          type="date"
          name="day"
          min={day}
          value={on}
          onChange={(e) => setOn(e.target.value)}
        />
      </label>
      <QuickBlockFields
        defaultTitle={title.slice(0, 160)}
        defaultKind={kind}
        defaultStart={defaultStart}
        defaultEnd={defaultEnd}
        clock24
      />
      <OverlapCheck />
      {/* A planned block is a goal on screen (WI-152); the times are 24-hour (WI-158). */}
      <Button className="mt-3">Add goal</Button>
    </ActionForm>
  );
}
