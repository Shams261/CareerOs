'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useShortcutsEnabled } from './shortcuts-toggle';
import { buttonProps } from '@/components/ui/button-class';
import { EYEBROW, MUTED } from '@/components/ui/classes';

/** The layer over the page, the list in its middle. */
const BACKDROP =
  'look:fixed look:inset-0 look:z-30 look:grid look:place-items-center look:bg-[rgb(27_26_22/35%)] look:p-6';
/** The list: a small card of keys and what they do; it rises in. */
const DIALOG =
  'look:w-[min(360px,100%)] look:rounded-lg look:border look:border-border look:bg-surface look:px-[26px] look:py-[22px] look:[box-shadow:var(--shadow-md)] look:motion-safe:animate-[silsila-rise_var(--motion-normal)_var(--motion-easing)_both] look:[&_dl]:mx-0 look:[&_dl]:mt-3.5 look:[&_dl]:mb-0 look:[&_dl]:grid look:[&_dl]:gap-2.5 look:[&_dl>div]:grid look:[&_dl>div]:grid-cols-[64px_1fr] look:[&_dl>div]:items-center look:[&_dl>div]:gap-3 look:[&_dt]:m-0 look:[&_dd]:m-0 look:[&_dd]:text-[14px]';

export type Shortcut = {
  key: string;
  label: string;
  /** A `data-shortcut` name; the key presses that element. */
  press?: string;
  /** A path to open instead of pressing an element. */
  href?: string;
};

/**
 * Page keyboard shortcuts and the `?` overlay that lists them. Ignored while typing or when a
 * modifier is held; arrows move through days or weeks when `prev` and `next` are given.
 */
export function PageShortcuts({
  shortcuts,
  prev,
  next,
}: {
  shortcuts: Shortcut[];
  prev?: string;
  next?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const enabled = useShortcutsEnabled();
  const dialog = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open) dialog.current?.focus();
  }, [open]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      // A side panel that handled the key (Escape closes it) has already removed its
      // open marker by now, so a handled key must not also close the open row.
      if (event.defaultPrevented) return;
      if (document.documentElement.hasAttribute('data-panel-open')) return;
      // An open ⋯ or More menu takes the key (Escape closes it), never the page (WI-089).
      if (
        document.querySelector(
          '[data-ui~="more-menu-toggle"][aria-expanded="true"], [data-ui~="today-utils-toggle"][aria-expanded="true"]',
        )
      )
        return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) ||
          target.isContentEditable)
      )
        return;
      // A key pressed inside a dialog (Rumi's drawer, WI-144) belongs to it, never the page.
      if (target?.closest?.('[role="dialog"]')) return;
      if (event.key === 'Escape' && open) {
        setOpen(false);
        return;
      }
      if (event.key === '?') {
        setOpen((o) => !o);
        event.preventDefault();
        return;
      }
      // Single-key shortcuts can be switched off in Settings; ? and Escape always work.
      if (!enabled) return;
      if (event.key === 'ArrowLeft' && prev) {
        router.push(prev);
        event.preventDefault();
        return;
      }
      if (event.key === 'ArrowRight' && next) {
        router.push(next);
        event.preventDefault();
        return;
      }
      const hit = shortcuts.find(
        (s) => s.key.toLowerCase() === event.key.toLowerCase(),
      );
      if (!hit) return;
      if (hit.href) router.push(hit.href);
      else if (hit.press) {
        const el = document.querySelector<HTMLElement>(
          `[data-shortcut="${hit.press}"]`,
        );
        // A field is taken by typing in it; anything else by its press.
        if (el?.matches('input, textarea, select')) el.focus();
        else el?.click();
      }
      setOpen(false);
      event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [router, prev, next, shortcuts, open, enabled]);
  if (!open) return null;
  const rows: [string, string][] = [
    ...shortcuts.map((s) => [s.key.toUpperCase(), s.label] as [string, string]),
    // The arrows list whenever one of them works (WI-090: the first week has only →).
    ...(prev && next
      ? ([['← →', 'Previous and next']] as [string, string][])
      : prev
        ? ([['←', 'Previous']] as [string, string][])
        : next
          ? ([['→', 'Next']] as [string, string][])
          : []),
    ['⌘K', 'Search and run anything (Ctrl K)'],
    ['?', 'Show or hide this list'],
    ['Esc', 'Close'],
  ];
  return (
    <div className={BACKDROP} onClick={() => setOpen(false)}>
      <div
        className={DIALOG}
        role="dialog"
        aria-modal="true"
        aria-label="Keyboard shortcuts"
        tabIndex={-1}
        ref={dialog}
        onClick={(e) => e.stopPropagation()}
      >
        <p className={EYEBROW}>Keyboard</p>
        {!enabled && (
          <p className={MUTED}>
            Single-key shortcuts are off on this device (Settings → Appearance).
          </p>
        )}
        <dl>
          {rows.map(([k, label]) => (
            <div key={k}>
              <dt>
                <kbd>{k}</kbd>
              </dt>
              <dd>{label}</dd>
            </div>
          ))}
        </dl>
        <button
          type="button"
          {...buttonProps({ variant: 'secondary', size: 'small' }, 'mt-3')}
          onClick={() => setOpen(false)}
        >
          Close
        </button>
      </div>
    </div>
  );
}
