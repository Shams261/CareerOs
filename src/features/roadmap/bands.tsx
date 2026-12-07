'use client';
import Link from 'next/link';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { weekHref } from '@/lib/item-href';
import { ChevronDown, ChevronRight, Route } from 'lucide-react';
import { PanelButton } from '@/components/side-panel';
import { cn } from '@/lib/utils';
import { CHEVRON, CHEVRON_OPEN, DUE_COUNT } from './classes';
import { buttonProps } from '@/components/ui/button-class';
import { pillClass, PLAIN_LIST, ui } from '@/components/ui/classes';

// A roadmap's band: its icon, name, counts and chevron on one line; a phone drops the icon and
// puts the counts under the name.
const BAND =
  'grid w-full cursor-pointer grid-cols-[40px_minmax(0,1fr)_auto_20px] items-center gap-3.5 rounded-md border px-4 py-3.5 text-left [font:inherit] text-ink phone:grid-cols-[minmax(0,1fr)_20px] phone:px-3.5 phone:py-3';
// A closed band is a white card that outlines when pointed at; the open one is tinted and outlined.
const BAND_CLOSED = 'border-border bg-surface hover:border-primary';
const BAND_OPEN =
  'border-primary-soft bg-primary-soft [box-shadow:inset_0_0_0_1px_var(--primary)]';
const BAND_ICON =
  'grid size-10 place-items-center rounded-[10px] text-primary phone:hidden';
const BAND_NAME = 'min-w-0 text-[17px] font-bold [overflow-wrap:anywhere]';
const BAND_COUNTS =
  'inline-flex items-center gap-3 text-[13.5px] font-medium whitespace-nowrap text-ink-2 tabular-nums phone:col-start-1 phone:text-[13px]';
const BAND_CHEVRON = `${CHEVRON} phone:col-start-2 phone:[grid-row:1/span_2]`;
// The band's weeks: indented under the name; the current week is a card. (The old rule
// between weeks named a token that does not exist, so no line was ever drawn; none is drawn.)
const WEEKS = 'mx-0 mt-0.5 mb-1.5 grid pl-[54px] phone:pl-0';
const WEEK_CURRENT = 'mx-0 my-1 rounded-md border border-border bg-surface';
const WEEK_LINK =
  'group grid min-h-12 grid-cols-[minmax(0,1fr)_auto_18px] items-center gap-3 px-3.5 py-3 text-[15.5px] text-ink no-underline phone:px-2.5 phone:py-3 phone:text-[15px]';
const WEEK_NAME = 'min-w-0 [overflow-wrap:anywhere]';
const WEEK_COUNT =
  'inline-flex items-center gap-2.5 text-[13px] whitespace-nowrap text-meta tabular-nums';

type BandSection = {
  name: string;
  total: number;
  done: number;
  due: number;
};
export type Band = {
  id: string;
  title: string;
  done: number;
  total: number;
  due: number;
  /** The section holding the Continue item: marked Current, with the item's title. */
  current: string | null;
  nextTitle: string | null;
  sections: BandSection[];
};

const OPEN_KEY = 'silsila-roadmap-open';
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};
function readOpen() {
  try {
    return localStorage.getItem(OPEN_KEY);
  } catch {
    return null;
  }
}
/** The owner closed a band by hand: remembered as "none", so the default does not reopen it. */
const NONE = 'none';
function writeOpen(id: string | null) {
  try {
    localStorage.setItem(OPEN_KEY, id ?? NONE);
  } catch {
    /* storage unavailable: the band still opens for this view */
  }
  listeners.forEach((l) => l());
}

/**
 * The roadmaps as bands that open to their sections (WI-088, the shape of Practice's pattern
 * bands): one roadmap open at a time, remembered in this browser so Back from a week lands on
 * the open band. A section row is a link to its page; the current section (the one holding the
 * Continue item) is marked and names its next item; the last row adds items to the roadmap.
 * On a first visit the band holding the current work is open (WI-089).
 */
export function RoadmapBands({
  roadmaps,
  defaultOpen = null,
  open: asked = null,
}: {
  roadmaps: Band[];
  /** Open on a first visit, when nothing is remembered: the roadmap in use (WI-089, WI-158). */
  defaultOpen?: string | null;
  /** Open now, whatever was remembered: the roadmap a week's back link came from (WI-158). */
  open?: string | null;
}) {
  const remembered = useSyncExternalStore(subscribe, readOpen, () => null);
  // The asked band wins until the owner opens or closes one by hand; it is remembered too, so
  // Back from its next week lands on it again.
  const [pinned, setPinned] = useState(asked);
  useEffect(() => {
    if (pinned) writeOpen(pinned);
  }, [pinned]);
  const open =
    pinned ??
    (remembered === null
      ? defaultOpen
      : roadmaps.some((r) => r.id === remembered)
        ? remembered
        : null);
  return (
    <ul className={ui(PLAIN_LIST, 'mt-1 grid gap-2.5')}>
      {roadmaps.map((r) => {
        const isOpen = open === r.id;
        const left = r.total - r.done;
        const listId = `roadmap-sections-${r.id}`;
        return (
          <li key={r.id}>
            <h3 className="m-0 text-[length:inherit]">
              <button
                type="button"
                className={cn(BAND, isOpen ? BAND_OPEN : BAND_CLOSED)}
                aria-expanded={isOpen}
                aria-controls={listId}
                onClick={() => {
                  setPinned(null);
                  writeOpen(isOpen ? null : r.id);
                }}
              >
                <span
                  className={cn(
                    BAND_ICON,
                    isOpen ? 'bg-surface' : 'bg-primary-soft',
                  )}
                  aria-hidden="true"
                >
                  <Route size={20} />
                </span>
                <span className={BAND_NAME}>{r.title}</span>
                <span className={BAND_COUNTS}>
                  {r.total > 0 ? (
                    <span>
                      {r.done} done · {left} left
                    </span>
                  ) : (
                    <span>No items yet</span>
                  )}
                  {r.due > 0 && <span className={DUE_COUNT}>{r.due} due</span>}
                </span>
                <ChevronDown
                  size={18}
                  aria-hidden="true"
                  className={cn(
                    BAND_CHEVRON,
                    isOpen ? CHEVRON_OPEN : 'text-meta',
                  )}
                />
              </button>
            </h3>
            <div id={listId} hidden={!isOpen}>
              {isOpen && (
                <ol className={ui(PLAIN_LIST, WEEKS)}>
                  {r.sections.map((s) => {
                    const isCurrent = s.name === r.current;
                    return (
                      <li
                        key={s.name}
                        className={isCurrent ? WEEK_CURRENT : undefined}
                      >
                        <Link
                          prefetch={false}
                          className={WEEK_LINK}
                          href={weekHref(r.id, s.name)}
                        >
                          <span
                            className={cn(
                              WEEK_NAME,
                              isCurrent ? 'font-bold' : 'font-medium',
                            )}
                          >
                            <span className="group-hover:underline group-hover:underline-offset-[3px]">
                              {s.name}
                              {isCurrent && (
                                <span
                                  className={pillClass(
                                    'priority',
                                    'ml-2 px-[7px] py-0.5 align-[2px] text-[10px]',
                                  )}
                                >
                                  Current
                                </span>
                              )}
                            </span>
                            {isCurrent && r.nextTitle && (
                              <small className="mt-px block text-[12.5px] font-normal text-meta">
                                Next: {r.nextTitle}
                              </small>
                            )}
                          </span>
                          <span className={WEEK_COUNT}>
                            {s.due > 0 && (
                              <span className={DUE_COUNT}>{s.due} due</span>
                            )}
                            {s.done > 0
                              ? `${s.done} of ${s.total} done`
                              : `0 of ${s.total}`}
                          </span>
                          <ChevronRight
                            size={18}
                            aria-hidden="true"
                            className="text-meta"
                          />
                        </Link>
                      </li>
                    );
                  })}
                  <li className="px-3.5 py-2.5">
                    <PanelButton
                      panel={`add-items:${r.id}`}
                      {...buttonProps(
                        { variant: 'link' },
                        'text-[14.5px] font-semibold',
                      )}
                    >
                      + Add a week or items to {r.title}
                    </PanelButton>
                  </li>
                </ol>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
