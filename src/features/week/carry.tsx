'use client';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { settleAction } from './actions';

/**
 * The week's end, asked once (WI-152): what was not finished is carried into this week or
 * dropped. The week that ended keeps its own count either way.
 */
export function LastWeek({
  weekStart,
  line,
  titles,
}: {
  weekStart: string;
  /** "Last week: 3 of 5 done. 2 left." */
  line: string;
  titles: string[];
}) {
  return (
    <ActionForm
      action={settleAction}
      label="Last week's goals"
      broadcast="week"
      className="flex flex-col gap-2 rounded-md border border-border bg-surface-2 p-3"
    >
      <input type="hidden" name="weekStart" value={weekStart} />
      <p className="m-0 text-ink">
        <b>{line}</b> <span className="text-ink-2">{titles.join(' · ')}</span>
      </p>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" name="decision" value="carry">
          Carry to this week
        </Button>
        <Button variant="link" name="decision" value="drop">
          Drop
        </Button>
      </div>
    </ActionForm>
  );
}

/**
 * Last week's leftovers as one line (WI-174, the owner's choice after the walk-through of
 * 2026-12-13): they are carried or dropped in one place, Progress's Close the week, which asks
 * the rest of the week's end too. Goal only says how many are left and opens it.
 */
export function LastWeekLink({ line }: { line: string }) {
  return (
    <p className="m-0 flex flex-wrap items-baseline gap-x-3 gap-y-1 rounded-md border border-border bg-surface-2 px-3 py-2.5 text-ink">
      <b>{line}</b>
      <Link
        href="/progress#close-week-h"
        prefetch={false}
        className="inline-flex items-center gap-1 font-semibold text-primary underline underline-offset-4"
      >
        Close the week
        <ArrowRight size={15} aria-hidden="true" />
      </Link>
    </p>
  );
}
