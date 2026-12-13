'use client';
import {
  useEffect,
  useId,
  useRef,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { usePathname, useSearchParams } from 'next/navigation';
import { X } from 'lucide-react';
import { DisclosureContext } from '@/components/disclosure';
import { buttonProps } from '@/components/ui/button-class';

/** The layer over the page: the panel at the right edge. */
const ROOT = 'look:fixed look:inset-0 look:z-50 look:flex look:justify-end';
/** A modal sits in the middle with room around it, clear of the phone bar. */
const ROOT_MODAL =
  'look:fixed look:inset-0 look:z-50 look:flex look:items-center look:justify-center look:px-4 look:py-3 look:phone:px-3 look:phone:pt-4 look:phone:pb-[calc(72px+env(safe-area-inset-bottom))]';
const BACKDROP = 'look:absolute look:inset-0 look:bg-[rgb(27_26_22/35%)]';
/** The panel: full height on the right (the whole width on a phone); it slides in. */
const PANEL_BASE =
  'look:relative look:flex look:flex-col look:bg-surface look:[box-shadow:var(--shadow-md)] look:motion-safe:animate-[silsila-slide-in_180ms_var(--motion-easing)_both]';
const PANEL = `${PANEL_BASE} look:h-full look:w-[min(440px,100%)] look:[border-left:1px_solid_var(--border)] look:phone:w-full look:phone:[border-left:0]`;
/** A modal panel: its own height up to the screen's, rounded all round. */
const PANEL_MODAL = `${PANEL_BASE} look:h-auto look:max-h-[calc(100dvh-24px)] look:w-[min(520px,100%)] look:rounded-xl look:border look:border-border look:phone:max-h-[calc(100dvh-88px-env(safe-area-inset-bottom))]`;
/** The title and Close on one line over a hairline. */
const HEAD_BASE =
  'look:flex look:items-center look:justify-between look:gap-3 look:[border-bottom:1px_solid_var(--border-subtle)] look:[&_h2]:m-0 look:[&_h2]:text-[20px] look:[&_h2]:[overflow-wrap:anywhere]';
const HEAD = `${HEAD_BASE} look:px-[22px] look:pt-[18px] look:pb-3`;
const HEAD_MODAL = `${HEAD_BASE} look:px-5 look:pt-3.5 look:pb-2.5`;
/** The panel's content scrolls; a heading in it is 16px. */
const BODY_BASE =
  'look:flex-1 look:overflow-auto look:[&_h3]:mx-0 look:[&_h3]:mt-0 look:[&_h3]:mb-2 look:[&_h3]:text-[16px]';
const BODY = `${BODY_BASE} look:px-[22px] look:pt-4 look:pb-7`;
const BODY_MODAL = `${BODY_BASE} look:px-5 look:pt-3 look:pb-[18px]`;

/**
 * One modal side panel at a time (WI-020), shared by Today, Plan and Jobs since WI-022. The store holds which panel is open and the
 * button that opened it; the panel renders its children only while open, so one block form
 * is mounted at a time. While open, everything else on the page is `inert`, the page does
 * not scroll, focus stays inside, Escape closes, and focus returns to the opener.
 */
type State = {
  open: string | null;
  opener: HTMLElement | null;
  focus: string | null;
};
let state: State = { open: null, opener: null, focus: null };
let opened = 0;
const listeners = new Set<() => void>();
const set = (next: State) => {
  state = next;
  for (const fn of listeners) fn();
};
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};
const snapshot = () => state;
const serverSnapshot: State = { open: null, opener: null, focus: null };
export const openPanel = (
  id: string,
  opener: HTMLElement | null,
  focus: string | null = null,
) => {
  // Where the page stood when the panel was asked for.
  opened = typeof window === 'undefined' ? 0 : window.scrollY;
  set({ open: id, opener, focus });
};
function closeTo(fallback?: string) {
  const opener = state.opener;
  set({ open: null, opener: null, focus: null });
  // Focus returns after the panel has gone, so the opener is focusable again; when the opener
  // has left the page, to `fallback` (an element id), so the focus is never lost to the body.
  setTimeout(() => {
    if (opener?.isConnected) opener.focus({ preventScroll: true });
    else if (fallback)
      document.getElementById(fallback)?.focus({ preventScroll: true });
  }, 0);
}
export const closePanel = () => closeTo();
/**
 * WI-170: a panel whose card leaves the page (Close the week, once the week is closed) closes
 * with it, so the next card of that name does not open by itself; the focus goes to `then`
 * (an element id, focusable with `tabIndex={-1}`), since the card's button has gone.
 */
export function CloseWithCard({ id, then }: { id: string; then?: string }) {
  useEffect(
    () => () => {
      if (state.open === id) closeTo(then);
    },
    [id, then],
  );
  return null;
}
const usePanelState = () =>
  useSyncExternalStore(subscribe, snapshot, () => serverSnapshot);
/** The `focus` the open panel was asked for ("log", "edit"), for tabs inside it (WI-069). */
export const usePanelFocus = () => usePanelState().focus;

/** A button that opens a panel; `focus` names a `data-panel-focus` target inside it. */
export function PanelButton({
  panel,
  focus,
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  panel: string;
  focus?: string;
  children: ReactNode;
  'data-ui'?: string;
}) {
  const current = usePanelState();
  return (
    <button
      type="button"
      // A secondary button unless the caller gives its own look.
      {...(props.className === undefined
        ? buttonProps({ variant: 'secondary' })
        : {})}
      aria-haspopup="dialog"
      aria-expanded={current.open === panel}
      data-panel={panel}
      onClick={(e) => openPanel(panel, e.currentTarget, focus ?? null)}
      {...props}
    >
      {children}
    </button>
  );
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type=hidden]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * The panel itself. Rendered through a portal at the end of `<body>`, so `inert` on the
 * body's other children covers the shell, the navigation and the running strip.
 */
export function SidePanel({
  id,
  title,
  variant = 'side',
  children,
}: {
  id: string;
  title: string;
  /** `modal` centres the panel on the screen with its own scroll (WI-069: the block forms). */
  variant?: 'side' | 'modal';
  children: ReactNode;
}) {
  const current = usePanelState();
  const open = current.open === id;
  const root = useRef<HTMLDivElement>(null);
  const headingId = useId();
  const pathname = usePathname();
  const search = useSearchParams();
  const url = `${pathname}?${search.toString()}`;
  const seenUrl = useRef(url);
  // A link that ends in the panel's id (`/dsa#revision-queue`) opens it on arrival (WI-063).
  // The hash is used up (WI-159): a refresh or Back does not open the panel a second time.
  useEffect(() => {
    if (window.location.hash !== `#${id}`) return;
    openPanel(id, null);
    const url = new URL(window.location.href);
    url.hash = '';
    window.history.replaceState(null, '', url);
  }, [id]);
  // Navigating away (a chain day, a link in a row) closes the panel.
  useEffect(() => {
    if (seenUrl.current === url) return;
    seenUrl.current = url;
    if (open) closePanel();
  }, [url, open]);
  useEffect(() => {
    if (!open) return;
    const panel = root.current;
    if (!panel) return;
    // The page behind keeps its place: opening the bell from a scrolled page used to throw
    // it back to the top (2026-12-05). Put back after the panel has drawn, and on closing.
    const y = opened;
    const keep = () => {
      if (window.scrollY !== y) window.scrollTo(0, y);
    };
    const frame = requestAnimationFrame(keep);
    const others = [...document.body.children].filter((el) => el !== panel);
    const previouslyInert = others.filter((el) => el.hasAttribute('inert'));
    for (const el of others) el.setAttribute('inert', '');
    document.documentElement.setAttribute('data-panel-open', id);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const target =
      (current.focus &&
        panel.querySelector<HTMLElement>(
          `[data-panel-focus="${current.focus}"]`,
        )) ||
      panel.querySelector<HTMLElement>('[data-panel-heading]');
    // A form that asked for the cursor (Add a goal's first field) keeps it: typing at once
    // used to type nothing, the heading had taken the focus (2026-12-05).
    if (
      !panel.contains(document.activeElement) ||
      document.activeElement === panel
    )
      target?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closePanel();
        return;
      }
      if (e.key !== 'Tab') return;
      const items = [...panel.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
        (el) => el.getClientRects().length > 0,
      );
      if (!items.length) {
        e.preventDefault();
        return;
      }
      const first = items[0],
        last = items[items.length - 1],
        active = document.activeElement;
      if (e.shiftKey && (active === first || !panel.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      for (const el of others)
        if (!previouslyInert.includes(el)) el.removeAttribute('inert');
      document.documentElement.removeAttribute('data-panel-open');
      document.body.style.overflow = overflow;
      cancelAnimationFrame(frame);
      keep();
    };
    // The focus target is read once, when the panel opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, id]);
  if (!open) return null;
  return createPortal(
    <div className={variant === 'modal' ? ROOT_MODAL : ROOT} ref={root}>
      <div className={BACKDROP} onClick={closePanel} />
      <section
        className={variant === 'modal' ? PANEL_MODAL : PANEL}
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
      >
        <header className={variant === 'modal' ? HEAD_MODAL : HEAD}>
          <h2 id={headingId} tabIndex={-1} data-panel-heading>
            {title}
          </h2>
          <button
            type="button"
            {...buttonProps(
              { variant: 'secondary', size: 'small' },
              'side-panel-close',
            )}
            onClick={closePanel}
            aria-label={`Close ${title}`}
          >
            <X size={16} aria-hidden="true" /> Close
          </button>
        </header>
        <div className={variant === 'modal' ? BODY_MODAL : BODY}>
          <DisclosureContext.Provider value={{ close: closePanel }}>
            {children}
          </DisclosureContext.Provider>
        </div>
      </section>
    </div>,
    document.body,
  );
}
