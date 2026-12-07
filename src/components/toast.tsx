'use client';
import { useEffect, useSyncExternalStore } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { buttonProps } from '@/components/ui/button-class';
import { cn } from '@/lib/utils';

/** The stack of toasts: centred at the foot of the screen, above the phone bar. */
const HOST =
  'look:pointer-events-none look:fixed look:bottom-6 look:left-1/2 look:z-[70] look:grid look:w-[min(480px,calc(100vw-32px))] look:[transform:translateX(-50%)] look:gap-2 look:phone:bottom-[calc(80px+env(safe-area-inset-bottom))]';
/** One toast: a card with an amber edge, its icon, words and ×; it rises in. */
const TOAST =
  'look:pointer-events-auto look:grid look:grid-cols-[auto_minmax(0,1fr)_auto] look:items-start look:gap-2.5 look:rounded-[12px] look:border look:border-warning look:bg-surface look:py-3 look:pr-3 look:pl-3.5 look:text-[14px] look:leading-[1.5] look:text-ink look:[box-shadow:var(--shadow-md)] look:motion-safe:animate-[rise-in_240ms_var(--motion-easing)_both] look:[&>svg:first-child]:mt-[3px] look:[&>svg:first-child]:text-warning-text';
/** A note rather than a refusal: no icon, a grey edge. */
const INFO =
  'look:grid-cols-[minmax(0,1fr)_auto_auto] look:items-center look:border-border-strong';
const CLOSE =
  'look:cursor-pointer look:rounded-[6px] look:border-0 look:bg-transparent look:p-0.5 look:text-meta look:hover:bg-subtle look:hover:text-ink';

/**
 * Toasts (WI-080 fix): a refusal from a launcher or sidebar action shows as one floating card
 * at the foot of the screen instead of a line squeezed beside the button. Each toast leaves
 * by itself after a moment or on ×; `role="alert"` reads it out at once. One at a time since
 * WI-158 (UX-7): a new toast replaces the one before, and a floating answer (a row's Done ·
 * Undo) takes the place of a toast rather than sitting under it.
 */
export type Toast = {
  id: number;
  message: string;
  tone: 'warning' | 'info';
  /** WI-115: one action beside the message, such as Undo. */
  action?: { label: string; run: () => void };
};
const VISIBLE_MS = 7000;
let toasts: Toast[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const set = (next: Toast[]) => {
  toasts = next;
  for (const fn of listeners) fn();
};
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};
const empty: Toast[] = [];
/** The toasts on screen: one at most since WI-158. */
export const shownToasts = () => toasts;

const published = new Set<() => void>();
/** Told when a toast is published, so a floating answer at the same spot steps aside. */
export function onToast(fn: () => void) {
  published.add(fn);
  return () => {
    published.delete(fn);
  };
}
export function publishToast(
  message: string,
  tone: Toast['tone'] = 'warning',
  action?: Toast['action'],
) {
  const toast = { id: nextId++, message, tone, action };
  set([toast]);
  for (const fn of published) fn();
  setTimeout(() => dismissToast(toast.id), VISIBLE_MS);
}
/** Clears every toast: a floating answer is about to take their place. */
export function clearToasts() {
  if (toasts.length) set([]);
}
function dismissToast(id: number) {
  if (toasts.some((t) => t.id === id)) set(toasts.filter((t) => t.id !== id));
}

/** Mounted once in the shell. */
export function ToastHost() {
  const list = useSyncExternalStore(subscribe, shownToasts, () => empty);
  useEffect(() => {
    if (!list.length) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) set([]);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [list.length]);
  if (!list.length) return null;
  return (
    <div className={HOST} aria-label="Messages">
      {list.map((t) => (
        <div
          key={t.id}
          className={cn(TOAST, t.tone === 'info' && INFO)}
          role={t.tone === 'info' ? 'status' : 'alert'}
        >
          {t.tone === 'warning' && (
            <AlertTriangle size={16} aria-hidden="true" />
          )}
          <span className="toast-text">{t.message}</span>
          {t.action && (
            <button
              type="button"
              {...buttonProps(
                { variant: 'link' },
                'font-semibold whitespace-nowrap',
              )}
              onClick={() => {
                t.action!.run();
                dismissToast(t.id);
              }}
            >
              {t.action.label}
            </button>
          )}
          <button
            type="button"
            className={CLOSE}
            aria-label="Dismiss"
            onClick={() => dismissToast(t.id)}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  );
}
