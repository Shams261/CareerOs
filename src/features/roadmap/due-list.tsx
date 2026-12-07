'use client';
import Link from 'next/link';
import { closePanel } from '@/components/side-panel';
import { Button } from '@/components/ui/button';
import { studyWithRumi, type StudyRequest } from '@/lib/rumi';

export type DueRow = {
  id: string;
  title: string;
  href: string;
  /** "Backend engineering › Part 02 · Due since 5 Dec". */
  context: string;
  /** Quiz me: Grill Me on this item (its roadmap's Study AI and the owner's AI). */
  quiz: StudyRequest['item'] | null;
};

/**
 * The Due list on /roadmap (WI-159, ADR-040): each item due for revision, its place and since
 * when, and "Quiz me", Rumi's Grill Me on that item, where the revision deck's page was.
 */
export function DueList({
  rows,
  budget,
}: {
  rows: DueRow[];
  /** The month's AI line; null while Grill Me is off. */
  budget: string | null;
}) {
  if (!rows.length)
    return (
      <p className="m-0 text-[15px] text-ink-2">Nothing is due for revision.</p>
    );
  return (
    <ol className="m-0 list-none p-0" aria-label="Due for revision">
      {rows.map((r) => (
        <li
          key={r.id}
          data-due-item
          className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-0.5 border-t border-t-divider py-3 first:border-t-0"
        >
          <span className="min-w-0">
            <Link
              prefetch={false}
              className="font-semibold text-ink no-underline [overflow-wrap:anywhere] hover:underline"
              href={r.href}
              onClick={() => closePanel()}
            >
              {r.title}
            </Link>
            <span className="block text-[13px] text-ink-2">{r.context}</span>
          </span>
          {budget && r.quiz && (
            <Button
              type="button"
              variant="secondary"
              size="small"
              aria-label={`Quiz me on ${r.title}`}
              onClick={() => {
                closePanel();
                studyWithRumi({
                  kind: 'grill',
                  item: r.quiz!,
                  budget,
                  status: 'DONE',
                  revisionDue: true,
                });
              }}
            >
              Quiz me
            </Button>
          )}
        </li>
      ))}
    </ol>
  );
}
