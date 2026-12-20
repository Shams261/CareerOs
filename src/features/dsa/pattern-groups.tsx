'use client';
import Link from 'next/link';
import { sentenceStart } from '@/lib/copy';
import { useState } from 'react';
import { ArrowUpRight, Check, ChevronDown, Circle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Tally } from '@/components/tally';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { makeCurrentAction, patternCompleteAction } from './actions';
import type { PatternView, ProblemRowView } from './practice-view';

// A pattern's band: the chevron, the name, its count. The chevron sits at the start, so the
// round Rumi button at a phone's right edge never covers it (UX-7).
const BAND =
  'grid w-full min-h-13 cursor-pointer grid-cols-[18px_minmax(0,1fr)_auto] items-center gap-3 border-0 bg-transparent px-3 py-3 text-left text-ink phone:gap-2.5 phone:px-2';
const COUNT =
  'text-[13px] font-medium whitespace-nowrap text-ink-2 tabular-nums';
/** Every row inside an open pattern: one height, one hairline, tinted under the pointer. */
const LINE =
  'relative grid min-h-[52px] items-center gap-x-3 border-t border-t-divider py-2 pr-1 [&:hover]:bg-subtle';
/**
 * A problem in a strict grid (WI-155): name, difficulty, Solved, the revision state and the
 * way out, each in its own column of a fixed width in every row, empty or not. Its name lines
 * up with the pattern's name. On a phone the name takes its own line and the three facts keep
 * their columns under it.
 */
const ROW = cn(
  LINE,
  'grid-cols-[minmax(0,1fr)_64px_72px_128px_36px] pl-[42px] phone:grid-cols-[60px_72px_minmax(0,1fr)] phone:gap-y-0.5 phone:pl-3',
);
/** A lesson: its mark under the pattern's chevron, its title under the pattern's name. */
const LESSON_ROW = cn(
  LINE,
  'grid-cols-[18px_minmax(0,1fr)] pl-3 phone:gap-x-2.5 phone:pl-2',
);
const ROW_TITLE =
  "min-w-0 text-[15px] font-normal text-ink no-underline [overflow-wrap:anywhere] after:absolute after:inset-0 after:content-[''] [&:hover]:underline [&:hover]:underline-offset-4 phone:col-span-3";
// Inside a row that tints under the pointer, small text is ink-2 or a `-text` colour: the meta
// grey loses contrast on the tint.
const CELL = 'min-w-0 text-[13px] text-ink-2';
/** Colour on the word alone, never a box: easy, medium, hard. */
const LEVEL_TONE = {
  Easy: 'text-success-text',
  Medium: 'text-warning-text',
  Hard: 'text-danger',
} as const;
const REVISION_TONE = {
  next: 'text-primary',
  due: 'font-semibold text-warning-text',
  done: 'text-success-text',
} as const;
const OUT =
  'relative z-[1] inline-grid size-9 place-items-center justify-self-end rounded-md text-ink-2 no-underline [&:hover]:bg-surface [&:hover]:text-primary phone:hidden';

/** Writes the open pattern into the address (`?p=`), so Back and a refresh keep only it. */
function remember(id: string | null) {
  const url = new URL(window.location.href);
  if (id) url.searchParams.set('p', id);
  else url.searchParams.delete('p');
  url.hash = '';
  // `null`, so the App Router takes the new address as its own (it syncs a replaceState that
  // carries none of its state) and a server action's refresh keeps it.
  window.history.replaceState(null, '', url);
}

/**
 * The open phase's patterns (WI-155): one row each with its name, its count, Start (it becomes
 * the current study) and Mark done, each acting on the pattern in this phase (WI-168). No
 * pattern opens by itself: only the one the owner opened, kept in the address. Open, a pattern
 * shows its problems, and Foundations its lessons.
 */
export function PatternGroups({
  patterns,
  openId,
  label,
  inAddress = true,
}: {
  patterns: PatternView[];
  /** The pattern open on arrival: the one the address names, or none. */
  openId: string | null;
  /** Names the list for a screen reader ("Essentials patterns"). */
  label: string;
  /** The open pattern is kept in the address (not for the list of problems not in a phase). */
  inAddress?: boolean;
}) {
  const [open, setOpen] = useState<string | null>(openId);
  const toggle = (id: string) => {
    const next = open === id ? null : id;
    setOpen(next);
    if (inAddress) remember(next);
  };
  return (
    <ul
      // WI-170 (the owner's review): a list is light, a hairline and no offset shadow; the
      // page's one poster card is the Current study above it.
      className="m-0 list-none overflow-hidden rounded-lg border border-border bg-surface p-0 [box-shadow:var(--shadow-sm)]"
      aria-label={label}
    >
      {patterns.map((g) => (
        <li
          key={g.id}
          id={`p-${g.id}`}
          data-pattern
          data-complete={g.complete || undefined}
          className="scroll-mt-20 border-t border-t-divider first:border-t-0"
        >
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 pr-3 phone:grid-cols-[minmax(0,1fr)] phone:pr-2">
            <h3 className="m-0 min-w-0 text-[length:inherit] font-[inherit]">
              <button
                type="button"
                className={cn(BAND, '[&:hover]:bg-subtle')}
                aria-expanded={open === g.id}
                aria-controls={`pattern-${g.id}`}
                onClick={() => toggle(g.id)}
              >
                <ChevronDown
                  size={16}
                  aria-hidden="true"
                  className={cn(
                    'text-meta [transition:transform_var(--motion-fast)_var(--motion-easing)]',
                    open !== g.id && '[transform:rotate(-90deg)]',
                  )}
                />
                <span
                  className={cn(
                    'min-w-0 text-[15px] leading-snug tracking-[-0.005em] [overflow-wrap:anywhere]',
                    g.complete
                      ? 'font-medium text-ink-2'
                      : g.current
                        ? 'font-semibold'
                        : 'font-medium',
                  )}
                >
                  {g.name}
                  {g.current && !g.complete && (
                    <span className="sr-only"> (current)</span>
                  )}
                </span>
                {g.complete ? (
                  <span
                    className={cn(COUNT, 'font-semibold text-success-text')}
                  >
                    Done <span aria-hidden="true">✓</span>
                  </span>
                ) : (
                  <Tally
                    done={g.done}
                    total={g.total}
                    word={g.kind === 'lessons' ? 'done' : 'solved'}
                  />
                )}
              </button>
            </h3>
            {g.workable && <PatternControls g={g} />}
          </div>
          <div id={`pattern-${g.id}`} hidden={open !== g.id}>
            {open === g.id && (
              <div className="pb-1">
                {g.kind === 'lessons'
                  ? g.lessons.map((l) => <LessonRow key={l.id} l={l} />)
                  : g.rows.map((p) => <ProblemRow key={p.id} p={p} />)}
              </div>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

/**
 * Start (the current study, no timer) and Mark done, or Not done on a pattern marked done.
 * A pattern is one topic across the phases; both act on it in this row's phase (WI-168), so
 * Start lands on the row pressed and Done ✓ is this phase's alone.
 */
function PatternControls({ g }: { g: PatternView }) {
  // Fixed slots, so every row's count and buttons line up whether Start is there or not.
  const slots =
    'grid grid-cols-[64px_136px] items-center justify-items-end whitespace-nowrap gap-2 phone:flex phone:justify-start phone:pb-2.5 phone:pl-[38px]';
  const phase = g.phase ? (
    <input type="hidden" name="phase" value={g.phase} />
  ) : null;
  return (
    <div className={slots}>
      {/* Nothing to start on a pattern done, marked or with every problem solved (the owner's
          review of WI-170). */}
      {g.complete || g.current || (g.total > 0 && g.done >= g.total) ? (
        <span className="phone:hidden" />
      ) : (
        <ActionForm action={makeCurrentAction} label={`Start ${g.name}`} toast>
          <input type="hidden" name="id" value={g.id} />
          {phase}
          {/* The row's one boxed action; Mark done beside it is a quiet link. */}
          <Button
            variant="secondary"
            size="small"
            aria-label={`Start ${g.name}`}
          >
            Start
          </Button>
        </ActionForm>
      )}
      <ActionForm
        action={patternCompleteAction}
        label={g.complete ? `${g.name} not done` : `${g.name} done`}
        toast
      >
        <input type="hidden" name="id" value={g.id} />
        {phase}
        <input
          type="hidden"
          name="complete"
          value={g.complete ? 'false' : 'true'}
        />
        <Button
          variant="link"
          className="px-1"
          aria-label={
            g.complete ? `Not done: ${g.name}` : `Mark done: ${g.name}`
          }
        >
          {g.complete ? 'Not done' : 'Mark done'}
        </Button>
      </ActionForm>
    </div>
  );
}

function LessonRow({ l }: { l: PatternView['lessons'][number] }) {
  return (
    <div data-lesson data-done={l.done || undefined} className={LESSON_ROW}>
      {l.done ? (
        <span
          role="img"
          aria-label="Done"
          className="grid size-[18px] place-items-center rounded-pill bg-success-text text-surface"
        >
          <Check size={12} strokeWidth={3} aria-hidden="true" />
        </span>
      ) : (
        <span role="img" aria-label="Not done" className="grid size-[18px]">
          <Circle size={18} aria-hidden="true" className="text-meta" />
        </span>
      )}
      <Link
        prefetch={false}
        className={cn(ROW_TITLE, 'phone:col-span-1')}
        href={l.href}
      >
        {sentenceStart(l.title)}
      </Link>
    </div>
  );
}

function ProblemRow({
  p,
  pattern,
}: {
  p: ProblemRowView;
  /** In a list of several patterns, the row names its own. */
  pattern?: string;
}) {
  return (
    <div data-problem className={cn(ROW, pattern && 'pl-3')}>
      <span className="min-w-0 phone:col-span-3">
        <Link prefetch={false} className={ROW_TITLE} href={`/dsa/${p.id}`}>
          {sentenceStart(p.title)}
        </Link>
        {pattern && (
          <span className="block text-[13px] text-ink-2">{pattern}</span>
        )}
      </span>
      <span className={cn(CELL, 'font-medium', LEVEL_TONE[p.level])}>
        {p.level}
      </span>
      <span
        className={cn(
          CELL,
          'inline-flex items-center gap-1 font-medium text-success-text',
        )}
      >
        {p.solved && (
          <>
            <Check size={14} strokeWidth={2.5} aria-hidden="true" />
            Solved
          </>
        )}
      </span>
      <span
        className={cn(
          CELL,
          'inline-flex items-center gap-1 whitespace-nowrap tabular-nums',
          p.revision && REVISION_TONE[p.revision.tone],
        )}
      >
        {p.revision && (
          <>
            <span aria-hidden="true">{p.revision.text}</span>
            {p.revision.tone === 'done' && (
              <Check size={14} strokeWidth={2.5} aria-hidden="true" />
            )}
            <span className="sr-only">{p.revision.label}</span>
          </>
        )}
      </span>
      {p.url ? (
        <a
          className={OUT}
          href={p.url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Open ${sentenceStart(p.title)} on ${p.platform}`}
          title={`Open on ${p.platform}`}
        >
          <ArrowUpRight size={16} aria-hidden="true" />
        </a>
      ) : (
        <span className="phone:hidden" />
      )}
    </div>
  );
}

/** Find a problem's answer (WI-155): every match from every phase, each naming its pattern. */
export function ProblemRows({
  rows,
  label,
}: {
  rows: (ProblemRowView & { pattern: string })[];
  label: string;
}) {
  return (
    <div role="list" aria-label={label}>
      {rows.map((p) => (
        <div role="listitem" key={p.id}>
          <ProblemRow p={p} pattern={p.pattern} />
        </div>
      ))}
    </div>
  );
}
