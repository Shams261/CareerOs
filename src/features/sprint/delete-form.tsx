'use client';
import { useState } from 'react';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { deleteSprintAction } from './actions';

/** Delete sprint (WI-169): asked once more in the page, never in a browser dialog. */
export function DeleteSprint({ id }: { id: string }) {
  const [asking, setAsking] = useState(false);
  if (!asking)
    return (
      <Button type="button" variant="secondary" onClick={() => setAsking(true)}>
        Delete sprint
      </Button>
    );
  return (
    <ActionForm action={deleteSprintAction} label="Delete sprint">
      <input type="hidden" name="id" value={id} />
      <p className="m-0 mb-2 text-row-2 text-ink-2">
        Its report and data go for good. This can’t be undone.
      </p>
      <div className="flex gap-2">
        <Button variant="destructive">Delete for good</Button>
        <Button
          type="button"
          variant="secondary"
          onClick={() => setAsking(false)}
        >
          Cancel
        </Button>
      </div>
    </ActionForm>
  );
}
