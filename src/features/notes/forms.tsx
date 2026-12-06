'use client';
import { useState } from 'react';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import type { QuickNote } from '@/generated/prisma/client';
import { addNoteAction, noteOpAction } from './actions';
import { buttonProps } from '@/components/ui/button-class';
import {
  ACTIONS,
  LEARNING_NOTES,
  PLAIN_LIST,
  ui,
} from '@/components/ui/classes';
import { cn } from '@/lib/utils';

/** One field in the shell: a thought you do not want to lose lands on Today. */
export function CaptureForm() {
  return (
    <ActionForm
      action={addNoteAction}
      label="Note to self"
      className="look:[&_fieldset]:grid look:[&_fieldset]:gap-1.5 look:[&_input]:text-[13px] look:phone:mt-2.5 look:phone:[&_fieldset]:grid-cols-[1fr_auto] look:phone:[&_fieldset]:items-center look:[&_[data-ui~=form-message]]:mt-1 look:[&_[data-ui~=form-success]]:mt-1"
      resetOnSuccess
    >
      <input
        name="body"
        maxLength={500}
        required
        placeholder="Note to self…"
        aria-label="Note to self"
        autoComplete="off"
      />
      <Button
        variant="secondary"
        className="look:min-h-9 look:justify-self-start look:px-3 look:py-1.5"
      >
        Save
      </Button>
    </ActionForm>
  );
}

/** Notes waiting on Today. Done and Remove hide the row at once; a refusal brings it back. */
export function NoteList({ notes }: { notes: QuickNote[] }) {
  // The hidden rows belong to this list; a fresh list from the server (after Undo brings a
  // note back, WI-098) starts with none hidden.
  const [hidden, setHidden] = useState<{
    notes: QuickNote[];
    ids: ReadonlySet<string>;
  }>({ notes, ids: new Set() });
  const gone = hidden.notes === notes ? hidden.ids : new Set<string>();
  const hide = (id: string, on: boolean) =>
    setHidden((s) => {
      const next = new Set(s.notes === notes ? s.ids : []);
      if (on) next.add(id);
      else next.delete(id);
      return { notes, ids: next };
    });
  return (
    <ul className={PLAIN_LIST}>
      {notes.map((n) => (
        <li
          className={cn(
            'look:border-t look:border-t-divider look:px-0 look:py-3 look:first:[border-top:0] look:first:pt-0',
            gone.has(n.id) && 'look:hidden',
          )}
          data-ui="note-row"
          key={n.id}
        >
          <p className={LEARNING_NOTES}>{n.body}</p>
          <ActionForm
            action={noteOpAction}
            broadcast="notes"
            onPending={() => hide(n.id, true)}
            onSettled={(r) => {
              if (!r.ok) hide(n.id, false);
            }}
          >
            <input type="hidden" name="id" value={n.id} />
            <div className={ui(ACTIONS, 'look:mt-1.5')} data-ui="actions">
              <button
                {...buttonProps(
                  { variant: 'secondary' },
                  'look:min-h-[34px] look:px-2.5 look:py-[5px]',
                )}
                name="op"
                value="done"
                aria-label={`Done: ${n.body.slice(0, 60)}`}
              >
                Done
              </button>
              <button
                {...buttonProps(
                  { variant: 'secondary' },
                  'look:min-h-[34px] look:px-2.5 look:py-[5px]',
                )}
                name="op"
                value="remove"
                aria-label={`Remove note: ${n.body.slice(0, 60)}`}
              >
                Remove
              </button>
            </div>
          </ActionForm>
        </li>
      ))}
    </ul>
  );
}
