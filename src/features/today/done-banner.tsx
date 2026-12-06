'use client';
import { useSyncExternalStore } from 'react';
import { Check, X } from 'lucide-react';
import { buttonProps } from '@/components/ui/button-class';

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
  banner: { key: string; title: string };
}) {
  const seen = useSyncExternalStore(subscribe, read, () => '');
  if (seen === banner.key) return null;
  return (
    <section
      role="status"
      aria-label="Goal done"
      className="flex items-center gap-2 border-t border-divider bg-success-soft px-5 py-2 text-[0.92rem] phone:px-4"
    >
      <Check size={16} aria-hidden="true" className="flex-none text-success" />
      <p className="m-0 min-w-0 flex-1 font-semibold text-ink [overflow-wrap:anywhere]">
        {banner.title}
      </p>
      <button
        type="button"
        {...buttonProps(
          { variant: 'link' },
          'grid size-10 flex-none place-items-center',
        )}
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
