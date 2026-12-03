'use client';
import Link from 'next/link';
import { confidenceWord } from './words';
import { useEffect, useState } from 'react';
import {
  ChevronDown,
  Circle,
  CircleCheck,
  CircleDot,
  ExternalLink,
} from 'lucide-react';
import { CopyTopic } from './copy-topic';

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
  /** The text "Copy topic for ChatGPT" copies; absent where there is nothing to study. */
  copy?: string | null;
};

const tone = { RED: 'danger', YELLOW: 'warning', GREEN: 'success' } as const;
const level = { EASY: 'Easy', MEDIUM: 'Medium', HARD: 'Hard' } as const;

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
    <div className="problem-table">
      {groups.map((g) => {
        const isOpen = open.has(g.id);
        return (
          <div
            key={g.id}
            id={`p-${g.id}`}
            className="problem-group scroll-mt-4"
          >
            <button
              type="button"
              className={`pattern-band${isOpen ? ' is-open' : ''}${g.current ? ' is-current' : ''}`}
              aria-expanded={isOpen}
              aria-controls={`pattern-${g.id}`}
              onClick={() => toggle(g.id)}
            >
              <span className="pattern-band-name">
                {g.name}
                {g.platform && (
                  <span className="pattern-band-platform">{g.platform}</span>
                )}
              </span>
              <span className="pattern-band-meta">
                {g.total !== undefined
                  ? g.total > 0
                    ? `${g.solved ?? 0} of ${g.total} solved`
                    : `${g.learn?.length ?? 0} to learn`
                  : `${g.attempted} of ${g.rows.length} attempted`}
                {g.due > 0 && <span className="pill warning">{g.due} due</span>}
                {g.current && <span className="pill success">Current</span>}
              </span>
              <ChevronDown
                size={16}
                aria-hidden="true"
                className="pattern-band-chevron"
              />
            </button>
            <div
              id={`pattern-${g.id}`}
              className="problem-group-rows"
              hidden={!isOpen}
            >
              {(g.about || g.copy || !!g.prerequisites?.length) && (
                <div className="col-span-full flex flex-col gap-2 border-b border-divider px-0 py-3 text-[0.9rem] text-ink-2">
                  {g.about && <p className="m-0">{g.about}</p>}
                  {!!g.prerequisites?.length && (
                    <p className="m-0">
                      Before this:{' '}
                      {g.prerequisites.map((p, i) => (
                        <span key={p.label}>
                          {i > 0 && ', '}
                          <Link prefetch={false} className="link" href={p.href}>
                            {p.label}
                          </Link>
                        </span>
                      ))}
                    </p>
                  )}
                  {g.copy && <CopyTopic text={g.copy} />}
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
                            className="item-icon is-done shrink-0"
                          />
                        ) : l.status === 'IN_PROGRESS' ? (
                          <CircleDot
                            size={18}
                            aria-hidden="true"
                            className="item-icon is-active shrink-0"
                          />
                        ) : (
                          <Circle
                            size={18}
                            aria-hidden="true"
                            className="item-icon shrink-0"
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
                          <span className="pill warning">Revise today</span>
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
                    className="link"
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
                <div key={p.id} className="problem-line">
                  {/* The title's link reaches over the whole row (WI-091); the platform link at
                      the row's end sits above it. */}
                  <span className="problem-cell-title">
                    <Link
                      prefetch={false}
                      className="problem-title"
                      href={`/dsa/${p.id}`}
                    >
                      {p.title}
                    </Link>
                    {p.more && !p.phase && (
                      <span className="muted problem-tag">more practice</span>
                    )}
                    {p.phase && (
                      <span className="muted problem-tag">{p.phase}</span>
                    )}
                    {/* A technique names the way in, so it shows only once the problem has
                        been tried (WI-150). */}
                    {p.attempted &&
                      p.techniques?.map((t) => (
                        <span key={t} className="muted problem-tag">
                          {t}
                        </span>
                      ))}
                  </span>
                  {/* One meta line on a phone, two columns on a desktop (WI-093). */}
                  <span className="problem-cell-meta">
                    <span className="problem-cell-level">
                      {level[p.difficulty]}
                    </span>
                    <span className="problem-cell-status">
                      <span
                        className={`pill ${p.attempted ? tone[p.confidence] : ''}`}
                      >
                        {p.attempted
                          ? confidenceWord(p.confidence)
                          : 'Unattempted'}
                      </span>
                      {p.ladder && (
                        <span
                          className={`problem-date${p.ladder.state === 'due' ? ' is-due' : ''}${p.ladder.missed ? ' is-missed' : ''}`}
                        >
                          {p.ladder.text}
                        </span>
                      )}
                    </span>
                  </span>
                  <span className="problem-cell-open">
                    {p.url && (
                      <a
                        className="problem-open"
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
