'use client';
import { useEffect, useSyncExternalStore } from 'react';
import { PageShortcuts, type Shortcut } from '@/components/shortcuts';

/**
 * Grill Me's state on a roadmap week (WI-158, ARCH-6): read on the server behind its own
 * Suspense and error boundary, so the week renders without waiting for it and stays when it
 * fails; it arrives here and the open item's Ask Rumi tools appear with it.
 */
type Grill = { budget: string } | null;
let current: Grill = null;
const listeners = new Set<() => void>();
const set = (next: Grill) => {
  current = next;
  for (const fn of listeners) fn();
};
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};

/** Grill Me for this roadmap with the month's budget line; null while unknown or off. */
export const useGrill = () =>
  useSyncExternalStore(
    subscribe,
    () => current,
    () => null,
  );

/** Rendered by the streamed part of the page: hands its answer to the week. */
export function GrillState({ grill }: { grill: Grill }) {
  const budget = grill?.budget ?? null;
  useEffect(() => {
    set(budget === null ? null : { budget });
    return () => set(null);
  }, [budget]);
  return null;
}

/** The week's shortcuts, with G (Grill me on the open item) once Grill Me is offered. */
export function WeekShortcuts({
  shortcuts,
  prev,
  next,
}: {
  shortcuts: Shortcut[];
  prev?: string;
  next?: string;
}) {
  const grill = useGrill();
  const grillKey: Shortcut = {
    key: 'g',
    label: 'Grill me on the open item',
    press: 'row-grill',
  };
  return (
    <PageShortcuts
      prev={prev}
      next={next}
      shortcuts={
        grill
          ? [...shortcuts.slice(0, -1), grillKey, ...shortcuts.slice(-1)]
          : shortcuts
      }
    />
  );
}
