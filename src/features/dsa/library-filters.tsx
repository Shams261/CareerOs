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
 * Find a problem (WI-155): search, a status filter and a difficulty filter; all apply as you
 * type or choose, through the URL, so Back and refresh keep them. The search covers every phase
 * (UX-14): a name typed is found wherever it lives.
 */
export function LibraryFilters({
  q,
  status,
  level = '',
}: {
  q: string;
  status: string;
  level?: string;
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
  const apply = (next: { q?: string; status?: string; level?: string }) => {
    const p = new URLSearchParams(params.toString());
    const set = (key: string, value: string) => {
      if (value) p.set(key, value);
      else p.delete(key);
    };
    set('q', next.q ?? text);
    set('status', next.status ?? status);
    set('level', next.level ?? level);
    // The old "Search all phases" switch: every search covers them now.
    p.delete('scope');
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
        <span className="sr-only">Search problems</span>
        <input
          type="search"
          placeholder="Search every phase"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </label>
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
