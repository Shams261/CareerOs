'use client';
/**
 * The owner's waiting reminders as rows (WI-162, Part 8, D19): on Home's day beside the job
 * steps, and in Settings → Reminders under their switch. A bell, the words, the time, and
 * Remove (with Undo in the outlet). Not a goal, not counted.
 */
import { BellRing } from 'lucide-react';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { removeReminderAction } from './actions';

export type ReminderRow = { id: string; words: string; when: string };

export function OwnReminders({
  rows,
  className,
}: {
  rows: ReminderRow[];
  className?: string;
}) {
  if (!rows.length) return null;
  return (
    <div className={className}>
      <ol
        className="m-0 flex list-none flex-col p-0"
        aria-label="Your reminders"
      >
        {rows.map((r) => (
          <li
            key={r.id}
            className="grid grid-cols-[1.25rem_minmax(0,1fr)_auto] items-center gap-x-3 border-t border-divider py-3 first:border-t-0"
          >
            <BellRing size={16} aria-hidden="true" className="text-meta" />
            <div className="min-w-0">
              <p className="m-0 text-row font-semibold [overflow-wrap:anywhere]">
                {r.words}
              </p>
              <p className="m-0 text-row-2 text-meta">{r.when}</p>
            </div>
            <ActionForm
              action={removeReminderAction}
              label={`Remove reminder: ${r.words}`}
              broadcast="own-reminders"
            >
              <input type="hidden" name="id" value={r.id} />
              <Button variant="secondary" size="small">
                Remove
              </Button>
            </ActionForm>
          </li>
        ))}
      </ol>
    </div>
  );
}
