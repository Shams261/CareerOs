'use client';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { PRACTICE_PILL, PROBLEM_LINK } from './classes';
import { confidenceWord } from './words';
import { useEffect, useState } from 'react';
import {
  ChevronDown,
  Circle,
  CircleCheck,
  CircleDot,
  ExternalLink,
} from 'lucide-react';
import { linkProps } from '@/components/ui/button-class';
import { MUTED, pillClass, ui, ITEM_ICON } from '@/components/ui/classes';

type GroupRow = {
  id: string;
  title: string;
  more: boolean;
  difficulty: 'EASY' | 'MEDIUM' | 'HARD';
  url: string | null;
  /** "LeetCode": names the link at the row's end (WI-091). */
  platform: string;
  confidence: 'RED' | 'YELLOW' | 'GREEN';
  attempted: boolean;
  /** The revision ladder's line (WI-094): "Revision 1 of 3 · Due today", "2 of 3 · Nov 7". */
  ladder: {
    state: 'due' | 'upcoming' | 'finished';
    text: string;
    missed: boolean;
  } | null;
  /** "Variations": the row's phase, named where rows of several phases share a list. */
  phase?: string | null;
  /** Technique tags ("Fast/Slow Pointers", "Grid DP"). */
  techniques?: string[];
  /** Solved on the owner's own at least once. */
  solved?: boolean;
};
/** A lesson of the pattern (WI-147): a concept, an explanation, an exercise or a drill. */
type LessonRow = {
  id: string;
  title: string;
  href: string;
  status: 'NOT_STARTED' | 'IN_PROGRESS' | 'DONE';
  /** "Concept", "Explanation", "Exercise", "Drill", "Reading". */
  kind: string;
  minutes: number | null;
  /** Its concept revision is due today. */
  due: boolean;
};
export type Group = {
  id: string;
  name: string;
  /** The one platform every problem of the band is on, named once there (WI-093). */
  platform: string | null;
  current: boolean;
  attempted: number;
  due: number;
  rows: GroupRow[];
  /** The pattern's problems in this view before any filter, and those solved independently. */
  total?: number;
  solved?: number;
  /** One line on what the pattern is for. */
  about?: string | null;
  prerequisites?: { label: string; href: string }[];
  learn?: LessonRow[];
  /** A later phase's way back to the same lessons, never a copy of them. */
  fundamentals?: {
    label: string;
    href: string;
    done: number;
    total: number;
  } | null;
};

const tone = { RED: 'danger', YELLOW: 'warning', GREEN: 'success' } as const;
const level = { EASY: 'Easy', MEDIUM: 'Medium', HARD: 'Hard' } as const;

// Widths: Tailwind's `max-[1101px]` means "below 1101px", the old rules' "up to 1100px".
// Hover is `[&:hover]:`, which a touch screen keeps on the last tap as the old rules did.

// The library: four aligned columns (title, difficulty, status, platform), one below 1101px.
// It dims while a filter's page is on its way (the region is `#library`).
const TABLE = cn(
  'grid grid-cols-[minmax(0,1fr)_90px_280px_32px] items-center gap-x-5 gap-y-0 max-[1101px]:grid-cols-[minmax(0,1fr)]',
  '[#library.is-pending_&]:opacity-[0.55] [#library.is-pending_&]:[transition:opacity_var(--motion-fast)_var(--motion-easing)]',
);
// A pattern's band: the name left in ink, its counts and the chevron (WI-058). Narrow
// screens put the counts under the name.
const BAND = cn(
  'col-span-full grid cursor-pointer grid-cols-[1fr_auto_auto] items-center gap-3 border-0 border-t bg-none text-left font-bold text-ink [border-style:solid_none_none]',
  'max-[1101px]:grid-cols-[1fr_auto]',
);
// A closed band is a plain row; only the open one is tinted (WI-093).
const BAND_CLOSED =
  'mt-0 rounded-none border-t-divider bg-transparent px-2.5 py-3 [&:hover]:bg-subtle';
const BAND_OPEN =
  'mt-3 rounded-sm border-t-transparent bg-primary-soft px-3.5 py-2.5 [&:hover]:[filter:brightness(0.97)]';
// The owner's current pattern is outlined.
const BAND_CURRENT = '[box-shadow:inset_0_0_0_1px_var(--primary)]';
const BAND_NAME =
  'col-start-1 text-left text-[15px] tracking-[0.2px] max-[1101px]:row-start-1';
// Secondary ink: meta grey on the open band's tint is under 4.5:1.
const BAND_PLATFORM = 'ml-2 text-[13px] font-normal text-ink-2';
const BAND_META =
  'col-start-2 row-start-1 inline-flex items-center gap-2 text-[13px] font-medium text-ink-2 max-[1101px]:col-start-1 max-[1101px]:row-start-2';
const BAND_CHEVRON =
  'col-start-3 justify-self-end [transition:transform_var(--motion-fast)_var(--motion-easing)] max-[1101px]:col-start-2 max-[1101px]:row-start-1';

// A problem's row sits on the table's columns; below 1101px it is the title over one meta line.
const LINE = cn(
  'relative col-span-full grid grid-cols-subgrid items-center border-t border-t-divider px-0 py-2.5 [&:hover]:bg-subtle',
  'max-[1101px]:grid-cols-[minmax(0,1fr)] max-[1101px]:gap-0.5 max-[1101px]:py-[9px]',
);
const CELL_TITLE = 'flex min-w-0 items-baseline gap-2 max-[1101px]:flex-wrap';
const TAG = ui(MUTED, 'text-[13px] whitespace-nowrap');
// The difficulty and the status are two columns on a desktop, one line on a phone (WI-093).
const CELL_META =
  'contents max-[1101px]:flex max-[1101px]:flex-wrap max-[1101px]:items-center max-[1101px]:gap-x-1.5 max-[1101px]:gap-y-1 max-[1101px]:text-[13px]';
// Difficulty in meta ink (WI-093): colour belongs to the confidence and the due state.
const CELL_LEVEL =
  'overflow-hidden text-[13px] text-ellipsis whitespace-nowrap text-meta';
// On the one meta line a dot goes before the status and before its date.
const DOT_BEFORE =
  "max-[1101px]:before:mr-1.5 max-[1101px]:before:text-meta max-[1101px]:before:content-['·']";
const CELL_STATUS = `inline-flex items-center gap-2.5 whitespace-nowrap max-[1101px]:gap-1.5 ${DOT_BEFORE}`;
const LADDER_DATE = `min-w-0 text-left text-[13px] whitespace-nowrap tabular-nums ${DOT_BEFORE}`;
// The platform link sits above the title's link, which reaches over the row (WI-091).
const CELL_OPEN =
  'relative z-[1] justify-self-end text-[13px] whitespace-nowrap max-[1101px]:hidden';
const OPEN_LINK =
  'inline-flex items-center gap-1 rounded-[4px] px-2 py-1 text-ink-2 no-underline [&:hover]:bg-surface [&:hover]:text-primary';

/**
 * Patterns as bands that open to their problems; the open set starts from `openIds`. A closed
 * band is a plain row and only the open one is tinted (WI-093); the rows carry the title, the
 * difficulty in meta ink, the confidence and the due state, and the platform as an icon.
 */
export function PatternGroups({
  groups,
  openIds,
}: {
  groups: Group[];
  openIds: string[];
}) {
  const [open, setOpen] = useState<Set<string>>(() => new Set(openIds));
  // A link to a pattern (`#p-<id>`: a prerequisite, a way back to the fundamentals) opens it.
  useEffect(() => {
    const onHash = () => {
      const id = window.location.hash.replace(/^#p-/, '');
      if (id && groups.some((g) => g.id === id))
        setOpen((prev) => new Set(prev).add(id));
    };
    onHash();
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [groups]);
  const toggle = (id: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  return (
    <div className={TABLE}>
      {groups.map((g) => {
        const isOpen = open.has(g.id);
        return (
          <div
            key={g.id}
            id={`p-${g.id}`}
            data-pattern
            className="contents scroll-mt-4"
          >
            <button
              type="button"
              className={cn(
                BAND,
                isOpen ? BAND_OPEN : BAND_CLOSED,
                g.current && BAND_CURRENT,
              )}
              aria-expanded={isOpen}
              aria-controls={`pattern-${g.id}`}
              onClick={() => toggle(g.id)}
            >
              <span className={BAND_NAME}>
                {g.name}
                {g.platform && (
                  <span className={BAND_PLATFORM}>{g.platform}</span>
                )}
              </span>
              <span className={BAND_META}>
                {g.total !== undefined
                  ? g.total > 0
                    ? `${g.solved ?? 0} of ${g.total} solved`
                    : `${g.learn?.length ?? 0} to learn`
                  : `${g.attempted} of ${g.rows.length} attempted`}
                {g.due > 0 && (
                  <span className={pillClass('warning', PRACTICE_PILL)}>
                    {g.due} due
                  </span>
                )}
                {g.current && (
                  <span className={pillClass('success', PRACTICE_PILL)}>
                    Current
                  </span>
                )}
              </span>
              <ChevronDown
                size={16}
                aria-hidden="true"
                className={cn(
                  BAND_CHEVRON,
                  isOpen && '[transform:rotate(180deg)]',
                )}
              />
            </button>
            <div
              id={`pattern-${g.id}`}
              className="col-span-full grid grid-cols-subgrid"
              hidden={!isOpen}
            >
              {(g.about || !!g.prerequisites?.length) && (
                <div className="col-span-full flex flex-col gap-2 border-b border-divider px-0 py-3 text-[0.9rem] text-ink-2">
                  {g.about && <p className="m-0">{g.about}</p>}
                  {!!g.prerequisites?.length && (
                    <p className="m-0">
                      Before this:{' '}
                      {g.prerequisites.map((p, i) => (
                        <span key={p.label}>
                          {i > 0 && ', '}
                          <Link prefetch={false} {...linkProps()} href={p.href}>
                            {p.label}
                          </Link>
                        </span>
                      ))}
                    </p>
                  )}
                </div>
              )}
              {!!g.learn?.length && (
                <section
                  className="col-span-full"
                  aria-label={`Learn ${g.name}`}
                >
                  <h3 className="m-0 px-0 pt-3 pb-1 text-[0.78rem] font-semibold tracking-wide text-meta uppercase">
                    Learn
                  </h3>
                  <ol className="m-0 list-none p-0">
                    {g.learn.map((l) => (
                      <li
                        key={l.id}
                        className="relative flex min-h-11 items-center gap-3 border-b border-divider px-0 py-2 hover:bg-surface-2"
                      >
                        {l.status === 'DONE' ? (
                          <CircleCheck
                            size={18}
                            aria-hidden="true"
                            className={ui(
                              ITEM_ICON,
                              'look:text-success shrink-0',
                            )}
                          />
                        ) : l.status === 'IN_PROGRESS' ? (
                          <CircleDot
                            size={18}
                            aria-hidden="true"
                            className={ui(
                              ITEM_ICON,
                              'look:text-primary shrink-0',
                            )}
                          />
                        ) : (
                          <Circle
                            size={18}
                            aria-hidden="true"
                            className={ui(ITEM_ICON, 'shrink-0')}
                          />
                        )}
                        <span className="min-w-0 flex-1">
                          <Link
                            prefetch={false}
                            href={l.href}
                            className="font-medium text-ink no-underline after:absolute after:inset-0 hover:underline"
                          >
                            {l.title}
                          </Link>
                          <span className="block text-[0.8rem] text-meta">
                            {l.kind}
                            {l.minutes ? ` · ${l.minutes} min` : ''}
                            {l.status === 'DONE'
                              ? ' · Done'
                              : l.status === 'IN_PROGRESS'
                                ? ' · Started'
                                : ''}
                          </span>
                        </span>
                        {l.due && (
                          <span className={pillClass('warning')}>
                            Revise today
                          </span>
                        )}
                      </li>
                    ))}
                  </ol>
                </section>
              )}
              {g.fundamentals && (
                <p className="col-span-full m-0 border-b border-divider px-0 py-3 text-[0.9rem]">
                  <Link
                    prefetch={false}
                    {...linkProps()}
                    href={g.fundamentals.href}
                  >
                    Fundamentals: {g.fundamentals.label}
                  </Link>
                  <span className="text-meta">
                    {' '}
                    · {g.fundamentals.done} of {g.fundamentals.total} done
                  </span>
                </p>
              )}
              {g.rows.length > 0 &&
                (!!g.learn?.length || !!g.fundamentals || !!g.about) && (
                  <h3 className="col-span-full m-0 px-0 pt-3 pb-1 text-[0.78rem] font-semibold tracking-wide text-meta uppercase">
                    Practice
                  </h3>
                )}
              {g.rows.map((p) => (
                <div key={p.id} data-problem className={LINE}>
                  {/* The title's link reaches over the whole row (WI-091); the platform link at
                      the row's end sits above it. */}
                  <span className={CELL_TITLE}>
                    <Link
                      prefetch={false}
                      className={`${PROBLEM_LINK} after:absolute after:inset-0 after:content-['']`}
                      href={`/dsa/${p.id}`}
                    >
                      {p.title}
                    </Link>
                    {p.more && !p.phase && (
                      <span className={TAG}>more practice</span>
                    )}
                    {p.phase && <span className={TAG}>{p.phase}</span>}
                    {/* A technique names the way in, so it shows only once the problem has
                        been tried (WI-150). */}
                    {p.attempted &&
                      p.techniques?.map((t) => (
                        <span key={t} className={TAG}>
                          {t}
                        </span>
                      ))}
                  </span>
                  {/* One meta line on a phone, two columns on a desktop (WI-093). */}
                  <span className={CELL_META}>
                    <span className={CELL_LEVEL}>{level[p.difficulty]}</span>
                    <span className={CELL_STATUS}>
                      <span
                        className={pillClass(
                          p.attempted ? tone[p.confidence] : null,
                          PRACTICE_PILL,
                        )}
                      >
                        {p.attempted
                          ? confidenceWord(p.confidence)
                          : 'Unattempted'}
                      </span>
                      {p.ladder && (
                        <span
                          className={cn(
                            LADDER_DATE,
                            // Due today reads as a warning; a missed step in red until then.
                            p.ladder.state === 'due'
                              ? 'font-semibold text-warning-text'
                              : p.ladder.missed
                                ? 'text-danger'
                                : 'text-meta',
                          )}
                        >
                          {p.ladder.text}
                        </span>
                      )}
                    </span>
                  </span>
                  <span className={CELL_OPEN}>
                    {p.url && (
                      <a
                        className={OPEN_LINK}
                        href={p.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Open ${p.title} on ${p.platform}`}
                        title={`Open on ${p.platform}`}
                      >
                        <ExternalLink size={15} aria-hidden="true" />
                      </a>
                    )}
                  </span>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
