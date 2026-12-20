'use client';
import Link from 'next/link';
import { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { buttonProps } from '@/components/ui/button-class';
import { cn } from '@/lib/utils';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { Tally } from '@/components/tally';
import { partCompleteAction, startPartAction } from './actions';

type PartRow = {
  name: string;
  /** The part's stored name, as the items carry it. */
  section: string;
  /** The owner marked it done (WI-184). */
  marked: boolean;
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
  /** The part in study (its stored name), and its next item's title; null on other roadmaps. */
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
 * marked and names its next item. Since WI-184 a part's row is Practice's pattern row: its
 * count, Start (it becomes the current study) and Mark done (the owner's mark). A finished roadmap says so in one plain line.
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
                    <Tally done={r.done} total={r.total} />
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
                      const current = p.section === r.current && !finished;
                      return (
                        <li
                          key={p.name}
                          className="border-t border-t-divider first:border-t-0"
                        >
                          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 pr-3 phone:grid-cols-[minmax(0,1fr)] phone:pr-2">
                            <Link
                              prefetch={false}
                              href={p.href}
                              className="group grid min-h-13 grid-cols-[18px_minmax(0,1fr)_auto] items-center gap-3 px-3 py-3 text-ink no-underline hover:bg-subtle phone:gap-2.5 phone:px-2"
                            >
                              <ChevronRight
                                size={16}
                                aria-hidden="true"
                                className="text-meta"
                              />
                              <span className="min-w-0">
                                <span className="block text-[15px] [overflow-wrap:anywhere]">
                                  <span className="text-[13px] font-semibold text-ink-2 tabular-nums">
                                    {p.label}
                                  </span>{' '}
                                  <span
                                    className={cn(
                                      'group-hover:underline group-hover:underline-offset-4',
                                      p.marked
                                        ? 'font-medium text-ink-2'
                                        : current
                                          ? 'font-semibold'
                                          : 'font-medium',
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
                              <span className="flex items-baseline gap-2.5 whitespace-nowrap">
                                {p.due > 0 && (
                                  <span className="text-[13px] font-semibold text-warning-text tabular-nums">
                                    {p.due} due
                                  </span>
                                )}
                                {p.marked ? (
                                  <span className="text-[13px] font-semibold text-success-text">
                                    Done <span aria-hidden="true">✓</span>
                                  </span>
                                ) : (
                                  <Tally done={p.done} total={p.total} />
                                )}
                              </span>
                            </Link>
                            <PartControls
                              roadmapId={r.id}
                              part={p}
                              current={current}
                            />
                          </div>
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

/**
 * Start (the current study, no timer) and Mark done, or Not done on a part marked done: the
 * slots of Practice's pattern row, so the two pages read alike (WI-184).
 */
function PartControls({
  roadmapId,
  part: p,
  current,
}: {
  roadmapId: string;
  part: PartRow;
  current: boolean;
}) {
  const fields = (
    <>
      <input type="hidden" name="id" value={roadmapId} />
      <input type="hidden" name="part" value={p.section} />
    </>
  );
  return (
    <div className="grid grid-cols-[64px_96px] items-center justify-items-end gap-2 whitespace-nowrap phone:flex phone:justify-start phone:pb-2.5 phone:pl-[38px]">
      {/* Nothing to start on a part done, marked or already the one in study. */}
      {p.marked || current || (p.total > 0 && p.done >= p.total) ? (
        <span className="phone:hidden" />
      ) : (
        <ActionForm
          action={startPartAction}
          label={`Start ${p.name}`}
          broadcast="roadmaps"
        >
          {fields}
          <Button
            variant="secondary"
            size="small"
            aria-label={`Start ${p.name}`}
          >
            Start
          </Button>
        </ActionForm>
      )}
      <ActionForm
        action={partCompleteAction}
        label={p.marked ? `${p.name} not done` : `${p.name} done`}
        broadcast="roadmaps"
      >
        {fields}
        <input
          type="hidden"
          name="complete"
          value={p.marked ? 'false' : 'true'}
        />
        <Button
          variant="link"
          className="px-1"
          aria-label={p.marked ? `Not done: ${p.name}` : `Mark done: ${p.name}`}
        >
          {p.marked ? 'Not done' : 'Mark done'}
        </Button>
      </ActionForm>
    </div>
  );
}
