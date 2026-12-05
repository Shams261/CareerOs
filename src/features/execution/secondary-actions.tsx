'use client';
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Ellipsis } from 'lucide-react';
import { opensUp } from '@/components/menu-room';
import { cn } from '@/lib/utils';

/**
 * The row's menu, open: a small card under (or above) its button, its entries stacked and
 * plain; Skip asks for its reason in place inside it.
 */
const MENU = cn(
  'absolute top-[calc(100%+6px)] right-0 z-[6] grid min-w-[200px] gap-0.5 rounded-[12px] border border-border bg-surface p-1.5 [box-shadow:var(--shadow-md)]',
  'data-[up]:top-auto data-[up]:bottom-[calc(100%+6px)] phone:left-auto phone:max-w-[calc(100vw-32px)]',
  '[&_.button]:w-full [&_.button]:justify-start [&_.button]:border-transparent [&_.button]:bg-transparent [&_.button]:shadow-none [&_.button:hover]:bg-subtle phone:[&_.button]:min-h-10',
  '[&_[data-skip]]:grid [&_[data-skip-ask]]:static [&_[data-skip-ask]]:w-auto [&_[data-skip-ask]]:border-0 [&_[data-skip-ask]]:px-2 [&_[data-skip-ask]]:pt-1 [&_[data-skip-ask]]:pb-1.5 [&_[data-skip-ask]]:shadow-none',
  '[&_[data-skip-ask]_.actions_.button]:w-auto [&_[data-skip-ask]_.actions_.button]:border-border [&_[data-skip-ask]_.actions_.button:not(.secondary)]:bg-primary [&_[data-skip-ask]_.actions_.button:not(.secondary)]:text-[color:var(--on-primary)]',
);

/**
 * The block's secondary actions (Complete, Skip, Cancel). On a desktop they show inline;
 * on a phone they sit behind a toggle so each block leads with one button. With `always`
 * they sit behind a labelled More button at every width (the agenda rows, WI-020) and open
 * as a menu under it (WI-071), stacked, so the row never widens or wraps its title. Escape
 * and a click outside close the menu.
 */
export function SecondaryActions({
  children,
  title,
  always = false,
}: {
  children: ReactNode;
  title: string;
  always?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLSpanElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [up, setUp] = useState(false);
  // Before paint: the menu opens above its button when the card or the screen would cut it off.
  useLayoutEffect(() => {
    if (!open || !always || !toggle.current || !list.current) return;
    setUp(opensUp(toggle.current, list.current));
  }, [open, always]);
  useEffect(() => {
    if (!open || !always) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault();
        setOpen(false);
      }
    };
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
    };
  }, [open, always]);
  return (
    <span
      ref={root}
      className={
        always
          ? 'relative inline-flex phone:[[data-part=actions]_&]:static'
          : 'contents'
      }
    >
      <button
        ref={toggle}
        type="button"
        className={cn(
          'button secondary',
          always
            ? // The row's quiet "⋯": no box, the meta ink, a 40px target on a phone.
              'small min-h-7 border-0 bg-transparent bg-none px-1 py-0 text-meta hover:text-primary phone:min-h-10 phone:min-w-10'
            : 'hidden phone:inline-flex phone:min-w-11 phone:px-2.5',
        )}
        aria-expanded={open}
        aria-haspopup={always ? 'true' : undefined}
        aria-label={`More actions for ${title}`}
        onClick={() => setOpen((o) => !o)}
      >
        <Ellipsis size={18} aria-hidden="true" />
      </button>
      <div
        ref={list}
        data-up={up && always ? '' : undefined}
        className={
          always
            ? open
              ? MENU
              : 'hidden'
            : open
              ? 'contents phone:flex phone:w-full phone:flex-wrap phone:gap-2'
              : 'contents phone:hidden'
        }
      >
        {children}
      </div>
    </span>
  );
}

/** Skip asks for its reason only after Skip is chosen (WI-020). */
export function SkipStep({
  title,
  small = false,
}: {
  title: string;
  small?: boolean;
}) {
  const [asking, setAsking] = useState(false);
  if (!asking)
    return (
      <button
        type="button"
        className={`button secondary${small ? ' small' : ''}`}
        onClick={() => setAsking(true)}
      >
        Skip<span className="sr-only">: {title}</span>
      </button>
    );
  return (
    <span className="relative inline-flex" data-skip>
      <button
        type="button"
        className={`button secondary${small ? ' small' : ''}`}
        aria-expanded="true"
        onClick={() => setAsking(false)}
      >
        Skip<span className="sr-only">: {title}</span>
      </button>
      <span
        className="absolute top-[calc(100%+6px)] right-0 z-[6] grid w-[260px] gap-2 rounded-[12px] border border-border bg-surface p-2.5 [box-shadow:var(--shadow-md)]"
        data-skip-ask
        role="group"
        aria-label="Skip this goal"
      >
        <input
          className="m-0 min-h-[34px] w-full px-2.5 py-1 text-[13px]"
          name="reason"
          maxLength={300}
          aria-label="Skip reason (optional)"
          placeholder="Reason (optional)"
          autoFocus
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              setAsking(false);
            }
          }}
        />
        <span className="actions flex gap-1.5">
          <button className="button small" name="action" value="skip">
            Skip goal<span className="sr-only">: {title}</span>
          </button>
          <button
            type="button"
            className="button secondary small"
            onClick={() => setAsking(false)}
          >
            Keep
          </button>
        </span>
      </span>
    </span>
  );
}
