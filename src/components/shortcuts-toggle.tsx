'use client';
import { useSyncExternalStore } from 'react';
import { CHECK, ui } from '@/components/ui/classes';

/** Single-key shortcuts can be switched off per browser (WCAG 2.1.4). */
const SHORTCUTS_KEY = 'silsila-shortcuts';
const listeners = new Set<() => void>();
const read = () => {
  try {
    return localStorage.getItem(SHORTCUTS_KEY) !== 'off';
  } catch {
    return true;
  }
};
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  window.addEventListener('storage', fn);
  return () => {
    listeners.delete(fn);
    window.removeEventListener('storage', fn);
  };
};
export const useShortcutsEnabled = () =>
  useSyncExternalStore(subscribe, read, () => true);

export function ShortcutsToggle({
  label = 'Single-key shortcuts on this device (? lists the ones a page has)',
  className = ui(CHECK, 'mt-3'),
  asSwitch = false,
}: {
  label?: string;
  className?: string;
  /** WI-165: only the switch, named by `label` for a screen reader (Settings' row). */
  asSwitch?: boolean;
}) {
  const enabled = useShortcutsEnabled();
  const change = (checked: boolean) => {
    try {
      if (checked) localStorage.removeItem(SHORTCUTS_KEY);
      else localStorage.setItem(SHORTCUTS_KEY, 'off');
    } catch {
      // Storage unavailable: the shortcuts simply stay on.
    }
    for (const fn of listeners) fn();
  };
  if (asSwitch)
    return (
      <input
        type="checkbox"
        role="switch"
        aria-label={label}
        checked={enabled}
        onChange={(e) => change(e.target.checked)}
      />
    );
  return (
    <label className={className} data-ui="check">
      <input
        type="checkbox"
        checked={enabled}
        onChange={(e) => change(e.target.checked)}
      />
      {label}
    </label>
  );
}
