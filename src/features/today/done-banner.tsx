'use client';
import { useSyncExternalStore } from 'react';
import { X } from 'lucide-react';
import { RumiPose } from '@/features/agent/pose';

const KEY = 'silsila-goal-done-seen';
const listeners = new Set<() => void>();
const read = () => {
  try {
    return sessionStorage.getItem(KEY) ?? '';
  } catch {
    return '';
  }
};
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};

/**
 * The acknowledgement after a goal (WI-152; the owner's whiteboard): the specific work, once.
 * Dismissed, it does not come back for that work; left alone, it goes when the ten minutes are
 * up (the server stops sending it). Nothing is stored beyond this tab.
 */
export function DoneBanner({
  banner,
}: {
  banner: { key: string; title: string; line: string };
}) {
  const seen = useSyncExternalStore(subscribe, read, () => '');
  if (seen === banner.key) return null;
  return (
    <section
      role="status"
      aria-label="Goal done"
      className="mb-3 flex items-center gap-3 rounded-lg border border-success bg-success-soft p-3"
    >
      <RumiPose pose="cheering" size={52} className="flex-none" />
      <div className="min-w-0 flex-1">
        <p className="m-0 font-semibold text-ink [overflow-wrap:anywhere]">
          {banner.title}
        </p>
        {banner.line && (
          <p className="m-0 text-[0.9rem] text-ink-2">{banner.line}</p>
        )}
      </div>
      <button
        type="button"
        className="link-button flex-none"
        aria-label="Dismiss"
        onClick={() => {
          try {
            sessionStorage.setItem(KEY, banner.key);
          } catch {
            /* storage unavailable: it goes with the next ten minutes */
          }
          for (const fn of listeners) fn();
        }}
      >
        <X size={18} aria-hidden="true" />
      </button>
    </section>
  );
}
