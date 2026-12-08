'use client';
import { useState } from 'react';
import { Search } from 'lucide-react';

/**
 * One live search on /jobs (WI-161, UX-9): typing hides the rows whose company and role do not
 * hold the words, in every list on the page. Nothing is sent; the rows are already here.
 */
export function JobSearch() {
  const [left, setLeft] = useState<number | null>(null);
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
            let shown = 0;
            document
              .querySelectorAll<HTMLElement>('[data-job-row]')
              .forEach((row) => {
                const hit = !q || row.dataset.jobRow!.includes(q);
                row.hidden = !hit;
                if (hit) shown += 1;
              });
            setLeft(q ? shown : null);
          }}
        />
      </label>
      <p className="m-0 text-[13px] text-meta" aria-live="polite">
        {left === 0 ? 'No application matches.' : ''}
      </p>
    </div>
  );
}
