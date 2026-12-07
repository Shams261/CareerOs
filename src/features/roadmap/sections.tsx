'use client';
import Link from 'next/link';
import { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { buttonProps } from '@/components/ui/button-class';
import { cn } from '@/lib/utils';

type PartRow = {
  name: string;
  /** "Part 01". */
  label: string;
  total: number;
  done: number;
  due: number;
  href: string;
};
export type RoadmapSection = {
  id: string;
  title: string;
  done: number;
  total: number;
  due: number;
  /** The part holding the Continue item, and that item's title. */
  current: string | null;
  nextTitle: string | null;
  parts: PartRow[];
};

/** Writes the open roadmap into the address (`?open=`), so Back and a refresh keep it. */
function remember(id: string | null) {
  const url = new URL(window.location.href);
  if (id) url.searchParams.set('open', id);
  else url.searchParams.delete('open');
  window.history.replaceState(null, '', url);
}

/**
 * The roadmaps as sections (WI-159, U), like Practice's phases: a bold heading with its count,
 * the open one strong with a short teal rule under its name, one open at a time and kept in
 * the address. Open, a roadmap lists its parts, each a link to its page; the current part is
 * marked and names its next item. A finished roadmap says so in one plain line.
 */
export function RoadmapSections({
  roadmaps,
  openId,
}: {
  roadmaps: RoadmapSection[];
  openId: string | null;
}) {
  const [open, setOpen] = useState<string | null>(openId);
  return (
    <div className="grid" data-ui="roadmap-sections">
      {roadmaps.map((r) => {
        const isOpen = open === r.id;
        const finished = r.total > 0 && r.done === r.total;
        return (
          <section
            key={r.id}
            aria-labelledby={`roadmap-${r.id}`}
            data-roadmap={r.id}
            data-open={isOpen || undefined}
            className="border-t border-t-border first:border-t-0"
          >
            <h2
              id={`roadmap-${r.id}`}
              className="m-0 min-w-0 text-[length:inherit]"
            >
              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={`roadmap-body-${r.id}`}
                onClick={() => {
                  const next = isOpen ? null : r.id;
                  setOpen(next);
                  remember(next);
                }}
                className={cn(
                  'group flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-md border-0 bg-transparent px-2 py-3 text-left [font:inherit] hover:bg-subtle phone:px-1',
                  isOpen ? 'text-ink' : 'text-ink-2',
                )}
              >
                <ChevronDown
                  size={18}
                  aria-hidden="true"
                  className={cn(
                    'flex-none [transition:transform_var(--motion-fast)_var(--motion-easing)] motion-reduce:[transition:none]',
                    isOpen
                      ? 'text-primary'
                      : 'text-meta [transform:rotate(-90deg)]',
                  )}
                />
                {/* One line on a phone, cut with "…" when it must be (WI-159): the count keeps its room. */}
                <span className="relative min-w-0 flex-1 pb-1.5 font-display text-[22px] leading-tight font-semibold tracking-[-0.01em] [overflow-wrap:anywhere] phone:truncate phone:text-[19px]">
                  {r.title}
                  {isOpen && (
                    <span
                      aria-hidden="true"
                      className="absolute bottom-0 left-0 h-0.5 w-6 rounded-pill bg-primary"
                    />
                  )}
                </span>
                <span className="flex flex-wrap justify-end gap-x-2.5 text-[13px] font-medium whitespace-nowrap text-ink-2 tabular-nums">
                  {r.due > 0 && (
                    <span className="font-semibold text-warning-text">
                      {r.due} due
                    </span>
                  )}
                  {finished ? (
                    <span className="text-success-text">
                      Finished <span aria-hidden="true">✓</span>
                    </span>
                  ) : r.total ? (
                    `${r.done} of ${r.total} done`
                  ) : (
                    'No items yet'
                  )}
                </span>
              </button>
            </h2>
            {isOpen && (
              <div id={`roadmap-body-${r.id}`} className="pt-1 pb-5">
                {finished && (
                  <p className="m-0 mb-2 px-2 text-[15px] text-ink-2">
                    All {r.total} done.
                  </p>
                )}
                {r.parts.length ? (
                  <ol className="m-0 list-none overflow-hidden rounded-lg border border-border bg-surface p-0 [box-shadow:var(--shadow-sm)]">
                    {r.parts.map((p) => {
                      const current = p.name === r.current && !finished;
                      return (
                        <li
                          key={p.name}
                          className="border-t border-t-divider first:border-t-0"
                        >
                          <Link
                            prefetch={false}
                            href={p.href}
                            className="group grid min-h-13 grid-cols-[minmax(0,1fr)_auto_16px] items-center gap-3 px-4 py-3 text-ink no-underline hover:bg-subtle phone:px-3"
                          >
                            <span className="min-w-0">
                              <span className="block text-[15px] [overflow-wrap:anywhere]">
                                <span className="text-[13px] font-semibold text-ink-2 tabular-nums">
                                  {p.label}
                                </span>{' '}
                                <span
                                  className={cn(
                                    'group-hover:underline group-hover:underline-offset-4',
                                    current ? 'font-semibold' : 'font-medium',
                                  )}
                                >
                                  {p.name}
                                </span>
                                {current && (
                                  <span className="ml-2 text-[12.5px] font-semibold text-primary">
                                    Current
                                  </span>
                                )}
                              </span>
                              {current && r.nextTitle && (
                                <span className="mt-0.5 block text-[13px] text-ink-2">
                                  Next: {r.nextTitle}
                                </span>
                              )}
                            </span>
                            <span className="flex gap-2.5 text-[13px] whitespace-nowrap text-ink-2 tabular-nums">
                              {p.due > 0 && (
                                <span className="font-semibold text-warning-text">
                                  {p.due} due
                                </span>
                              )}
                              {p.done} of {p.total}
                            </span>
                            <ChevronRight
                              size={16}
                              aria-hidden="true"
                              className="text-meta"
                            />
                          </Link>
                        </li>
                      );
                    })}
                  </ol>
                ) : (
                  <div className="flex flex-wrap items-center gap-3 px-2">
                    <p className="m-0 text-[15px] text-ink-2">No items yet.</p>
                    {/* Its own page opens with Add items (the panel opens from the hash). */}
                    <Link
                      prefetch={false}
                      {...buttonProps({ variant: 'secondary' })}
                      href={`/roadmap/${r.id}#add-items`}
                    >
                      Add items
                    </Link>
                  </div>
                )}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
