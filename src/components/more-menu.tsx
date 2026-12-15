'use client';
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Ellipsis } from 'lucide-react';
import { cn } from '@/lib/utils';
import { opensUp } from './menu-room';
import { buttonProps } from '@/components/ui/button-class';

/** The list under the ⋯: a floating card of rows, against the button's right edge. */
const LIST =
  'look:scroll-mt-[72px] look:absolute look:top-[calc(100%+6px)] look:right-0 look:z-[25] look:flex look:min-w-[220px] look:max-h-[min(24rem,70vh)] look:overflow-y-auto look:flex-col look:items-stretch look:rounded-[12px] look:border-2 look:border-outline look:bg-surface look:p-1.5 look:[box-shadow:var(--shadow-poster)] look:data-[align=start]:right-auto look:data-[align=start]:left-0';
/** A form in the list adds no box of its own; a button in it reads as a row, like an item. */
const LIST_INSIDE =
  'look:[&_form]:contents look:[&_[data-ui~=button]]:block look:[&_[data-ui~=button]]:min-h-10 look:[&_[data-ui~=button]]:w-full look:[&_[data-ui~=button]]:cursor-pointer look:[&_[data-ui~=button]]:rounded-[8px] look:[&_[data-ui~=button]]:[border:0] look:[&_[data-ui~=button]]:bg-transparent look:[&_[data-ui~=button]]:px-3 look:[&_[data-ui~=button]]:py-2 look:[&_[data-ui~=button]]:text-left look:[&_[data-ui~=button]]:text-[15px] look:[&_[data-ui~=button]]:font-medium look:[&_[data-ui~=button]]:text-ink look:[&_[data-ui~=button]]:[box-shadow:none] look:[&_[data-ui~=button]:hover]:[box-shadow:none] look:[&_[data-ui~=button]:hover]:[transform:none] look:[&_[data-ui~=button]:hover]:bg-subtle look:[&_[data-ui~=button]:focus-visible]:[outline-offset:-2px] look:[&_[data-ui~=button]:focus-visible]:[outline:2px_solid_var(--focus-ring)]';

/**
 * The "⋯" menu for a row's less-used actions (WI-063): a labelled button and a short list that
 * opens below it. The items stay in the DOM (and inside any form around the menu), so a submit
 * button in it still submits that form. Escape, a click outside, or choosing an item closes it.
 * The list lines up with the button's right edge, and with its left edge when that would push
 * it off the screen, as on a phone where the button wraps to the start of its row (WI-146).
 * It opens above the button when the card or the screen would cut it off below.
 * With `room` (WI-168, the final audit's T2-19) it always opens below and the row it sits in
 * (the nearest `[data-menu-room]`) makes room for it, so the open list covers no other row's
 * buttons: a list over a neighbour's Start left it a target under 24px.
 */
export function MoreMenu({
  label,
  children,
  className,
  icon,
  room = false,
}: {
  /** The button's accessible name, e.g. "More for Consistent hashing". */
  label: string;
  children: ReactNode;
  /** The caller's own utilities for the button (`size-10`, to match a row of actions). */
  className?: string;
  /** The button's icon: "⋯" unless a caller gives its own (a split button's caret, WI-159). */
  icon?: ReactNode;
  /** The row (`[data-menu-room]`) grows under the open list instead of the list covering the next. */
  room?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const [start, setStart] = useState(false);
  const [up, setUp] = useState(false);
  // A list too wide for either edge on a narrow screen moves just enough to fit (WI-159).
  const [shift, setShift] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  // Before paint: measure the list where it opens by default and flip it if it leaves the screen.
  useLayoutEffect(() => {
    if (!open || !list.current || !button.current) return;
    const width = list.current.offsetWidth;
    const b = button.current.getBoundingClientRect();
    const alignStart = b.right - width < 8;
    setStart(alignStart);
    const left = alignStart ? b.left : b.right - width;
    // The screen's right edge (named apart from the `room` prop it used to hide, WI-178).
    const edge = document.documentElement.clientWidth - 8;
    setShift(
      left + width > edge
        ? Math.max(8 - left, edge - (left + width))
        : left < 8
          ? 8 - left
          : 0,
    );
    if (!room) {
      setUp(opensUp(button.current, list.current));
      return;
    }
    setUp(false);
    const row = box.current?.closest<HTMLElement>('[data-menu-room]');
    if (!row) return;
    // The row's own padding under its words, the list's 6px gap, the list.
    const below = row.getBoundingClientRect().bottom;
    const listBottom = button.current.getBoundingClientRect().bottom + 6;
    const pad = parseFloat(getComputedStyle(row).paddingBottom) || 0;
    const need = listBottom + list.current.offsetHeight + pad - below;
    if (need > 0) row.style.paddingBottom = `${pad + need}px`;
    return () => {
      row.style.paddingBottom = '';
    };
  }, [open, room]);
  useEffect(() => {
    if (!open) return;
    // A row near the foot of the screen (a phone's bar sits there): bring the whole list in.
    list.current?.scrollIntoView?.({ block: 'nearest' });
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    };
    const onClick = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('click', onClick);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('click', onClick);
    };
  }, [open]);
  return (
    <div ref={box} className="relative inline-flex" data-ui="more-menu">
      <button
        ref={button}
        type="button"
        {...buttonProps(
          { variant: 'secondary', size: 'small', hook: 'more-menu-toggle' },
          'min-w-9',
          // WI-170 (the owner's review): the ⋯ is a bare icon, not a box; it shows its edge
          // only while pointed at or open, so a list of rows is not a column of boxes. A caller
          // with its own icon (a split button's caret, the stage menu) keeps its box.
          !icon &&
            'border-transparent bg-transparent hover:border-border-strong hover:bg-surface hover:[box-shadow:none] hover:[transform:none] aria-expanded:border-border-strong aria-expanded:bg-surface',
          className,
        )}
        aria-label={label}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
      >
        {icon ?? <Ellipsis size={16} aria-hidden="true" />}
      </button>
      <div
        ref={list}
        id={id}
        className={cn(
          LIST,
          LIST_INSIDE,
          'scroll-mb-4 data-[up]:top-auto data-[up]:bottom-[calc(100%+6px)] phone:scroll-mb-24',
        )}
        data-ui="more-menu-items"
        data-align={start ? 'start' : undefined}
        data-up={up ? '' : undefined}
        style={shift ? { transform: `translateX(${shift}px)` } : undefined}
        hidden={!open}
        onClick={(e) => {
          const hit = (e.target as HTMLElement).closest('button, a');
          if (!hit) return;
          // A field the browser refuses keeps the list open, so its message has a place to show.
          const form = hit instanceof HTMLButtonElement ? hit.form : null;
          if (form && !form.checkValidity()) return;
          setOpen(false);
        }}
      >
        {children}
      </div>
    </div>
  );
}
