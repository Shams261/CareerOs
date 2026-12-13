'use client';
import { useState } from 'react';
import Link from 'next/link';
import { Search } from 'lucide-react';
import { linkProps } from '@/components/ui/button-class';

/** A closed application the open list's search can still find (WI-167, T2-16). */
type ClosedName = { id: string; company: string; role: string };

/** How many closed matches are named before the link to the closed list. */
const CLOSED_SHOWN = 3;

/** Whether a company and role hold the typed words, as a row's `data-job-row` is matched. */
const jobMatches = (q: string, company: string, role: string) =>
  !q || `${company} ${role}`.toLowerCase().includes(q);

/**
 * One live search on /jobs (WI-161, UX-9): typing hides the rows whose company and role do not
 * hold the words, in every list on the page. Nothing is sent; the rows are already here. On the
 * open list it also names the closed applications that match (WI-167, T2-16), which are not
 * rows there, so a closed one is never reported as no match.
 */
export function JobSearch({ closed = [] }: { closed?: ClosedName[] }) {
  const [found, setFound] = useState<{
    left: number;
    closed: ClosedName[];
  } | null>(null);
  const shown = found?.closed.slice(0, CLOSED_SHOWN) ?? [];
  const more = (found?.closed.length ?? 0) - shown.length;
  return (
    <div className="mb-4 grid gap-1">
      <label className="relative m-0 block max-w-[22rem]">
        <span className="sr-only">Search company or role</span>
        <Search
          size={16}
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-meta"
        />
        <input
          type="search"
          placeholder="Search company or role"
          className="m-0 w-full pl-9"
          onChange={(e) => {
            const q = e.target.value.trim().toLowerCase();
            let left = 0;
            document
              .querySelectorAll<HTMLElement>('[data-job-row]')
              .forEach((row) => {
                const hit = !q || row.dataset.jobRow!.includes(q);
                row.hidden = !hit;
                if (hit) left += 1;
              });
            // The rest of Your move (WI-174) is searched too: shown while words are typed.
            document
              .querySelectorAll<HTMLElement>('[data-more-rows]')
              .forEach((el) => {
                el.hidden = !q && !('open' in el.dataset);
              });
            document
              .querySelectorAll<HTMLElement>('[data-more-button]')
              .forEach((el) => {
                el.hidden = Boolean(q);
              });
            setFound(
              q
                ? {
                    left,
                    closed: closed.filter((c) =>
                      jobMatches(q, c.company, c.role),
                    ),
                  }
                : null,
            );
          }}
        />
      </label>
      <p className="m-0 text-[13px] text-meta" aria-live="polite">
        {found && found.left === 0 && !found.closed.length
          ? 'No application matches.'
          : ''}
        {found && found.closed.length > 0 && (
          <>
            {found.left === 0 ? 'No open application matches · ' : ''}
            Closed:{' '}
            {shown.map((c, i) => (
              <span key={c.id}>
                {i > 0 && ', '}
                <Link {...linkProps()} href={`/jobs/${c.id}`} prefetch={false}>
                  {c.company} · {c.role}
                </Link>
              </span>
            ))}
            {more > 0 && (
              <>
                {', '}
                <Link
                  {...linkProps()}
                  href="/jobs?view=closed"
                  prefetch={false}
                >
                  {more} more
                </Link>
              </>
            )}
          </>
        )}
      </p>
    </div>
  );
}
