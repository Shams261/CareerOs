'use client';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Flame, X } from 'lucide-react';
import { cheerLine } from './cheer';

const KEY = 'silsila-streak-cheer';
const listeners = new Set<() => void>();
const read = () => {
  try {
    return localStorage.getItem(KEY) ?? '';
  } catch {
    // No storage: say nothing, rather than on every page.
    return 'off';
  }
};
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};
const seen = (key: string) => {
  try {
    localStorage.setItem(KEY, key);
  } catch {
    /* storage unavailable */
  }
  for (const fn of listeners) fn();
};

/**
 * Said once on the day today starts to count, on this device (WI-183): a small toast under the
 * header with the run and one fixed line. It goes by itself after eight seconds or when closed.
 */
export function StreakCheer({
  day,
  run,
  best,
}: {
  day: string;
  run: number;
  best: number;
}) {
  const key = `${day}:${run}`;
  const stored = useSyncExternalStore(subscribe, read, () => 'off');
  const [shown, setShown] = useState(false);
  // Marked seen when first shown, so another page of the same day stays quiet.
  useEffect(() => {
    if (stored === key || stored === 'off' || shown) return;
    const show = setTimeout(() => {
      setShown(true);
      seen(key);
    }, 0);
    return () => clearTimeout(show);
  }, [stored, key, shown]);
  useEffect(() => {
    if (!shown) return;
    const hide = setTimeout(() => setShown(false), 8000);
    return () => clearTimeout(hide);
  }, [shown]);
  if (!shown) return null;
  return (
    <div
      role="status"
      aria-label="Streak"
      className="pointer-events-none fixed top-[68px] left-1/2 z-40 flex w-max max-w-[calc(100vw-32px)] -translate-x-1/2 items-center gap-2.5 rounded-pill border-2 border-outline bg-surface py-1.5 pr-1.5 pl-3.5 text-small font-semibold text-ink [box-shadow:var(--shadow-poster-sm)] motion-safe:animate-[silsila-pop_500ms_var(--motion-easing)_both]"
    >
      <Flame
        size={18}
        aria-hidden="true"
        className="flex-none fill-[var(--gold)] text-warning motion-safe:animate-[streak-flicker_1.6s_ease-in-out_infinite]"
      />
      <span className="min-w-0 [overflow-wrap:anywhere]">
        {cheerLine(run, best)}
      </span>
      <button
        type="button"
        aria-label="Dismiss"
        className="pointer-events-auto grid size-8 flex-none place-items-center rounded-pill border-none bg-transparent text-meta hover:bg-subtle hover:text-ink"
        onClick={() => setShown(false)}
      >
        <X size={16} aria-hidden="true" />
      </button>
    </div>
  );
}
