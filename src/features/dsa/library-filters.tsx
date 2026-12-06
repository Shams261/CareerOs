'use client';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { STATUS_FILTERS } from './words';
import { usePendingRegion } from '@/components/pending-region';
import { ITEM_FILTERS } from '@/components/ui/classes';

const LEVELS = {
  '': 'Any difficulty',
  EASY: 'Easy',
  MEDIUM: 'Medium',
  HARD: 'Hard',
};

/**
 * Search, a status filter and a difficulty filter; all apply as you type or choose, through
 * the URL, so Back and refresh keep them. Since WI-147 the search covers the open phase, and
 * "Search all phases" widens it to the whole bank (`scope=all`), which the owner chooses.
 */
export function LibraryFilters({
  q,
  status,
  level = '',
  scope = 'phase',
  phaseName = null,
}: {
  q: string;
  status: string;
  level?: string;
  scope?: 'phase' | 'all';
  /** The open phase's name; null where there is one list only (no checkbox then). */
  phaseName?: string | null;
}) {
  const router = useRouter();
  const { start } = usePendingRegion();
  const params = useSearchParams();
  const [text, setText] = useState(q);
  const [seen, setSeen] = useState(q);
  if (q !== seen) {
    setSeen(q);
    setText(q);
  }
  // The box answers the press at once; the address follows a moment later.
  const [wide, setWide] = useState(scope === 'all');
  const [seenScope, setSeenScope] = useState(scope);
  if (scope !== seenScope) {
    setSeenScope(scope);
    setWide(scope === 'all');
  }
  const apply = (next: {
    q?: string;
    status?: string;
    level?: string;
    scope?: string;
  }) => {
    const p = new URLSearchParams(params.toString());
    const set = (key: string, value: string) => {
      if (value) p.set(key, value);
      else p.delete(key);
    };
    set('q', next.q ?? text);
    set('status', next.status ?? status);
    set('level', next.level ?? level);
    set('scope', (next.scope ?? scope) === 'all' ? 'all' : '');
    start(() => router.replace(`?${p.toString()}#library`, { scroll: false }));
  };
  useEffect(() => {
    if (text === q) return;
    const t = setTimeout(() => apply({ q: text }), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);
  return (
    <form
      className={ITEM_FILTERS}
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        apply({ q: text });
      }}
    >
      <label>
        <span className="sr-only">
          {phaseName && scope !== 'all'
            ? `Search ${phaseName}`
            : 'Search problems'}
        </span>
        <input
          type="search"
          placeholder={
            phaseName && scope !== 'all' ? `Search ${phaseName}` : 'Search'
          }
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      {phaseName && (
        <label className="flex min-h-9 items-center gap-2 text-[0.88rem] whitespace-nowrap text-ink-2">
          <input
            type="checkbox"
            className="size-4 min-h-0 p-0"
            checked={wide}
            onChange={(e) => {
              setWide(e.target.checked);
              apply({ scope: e.target.checked ? 'all' : '' });
            }}
          />
          Search all phases
        </label>
      )}
      <label>
        <span className="sr-only">Status</span>
        <select
          value={status}
          onChange={(e) => apply({ status: e.target.value })}
        >
          {Object.entries(STATUS_FILTERS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span className="sr-only">Difficulty</span>
        <select
          value={level}
          onChange={(e) => apply({ level: e.target.value })}
        >
          {Object.entries(LEVELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </label>
    </form>
  );
}
