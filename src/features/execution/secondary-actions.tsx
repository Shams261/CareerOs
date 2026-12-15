'use client';
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Ellipsis } from 'lucide-react';
import { menuPlacement, menuShift } from '@/components/menu-room';
import { cn } from '@/lib/utils';
import { buttonProps } from '@/components/ui/button-class';
import { ACTIONS, ui } from '@/components/ui/classes';

/**
 * The row's menu, open: a small card under (or above) its button, its entries stacked and
 * plain; Skip asks for its reason in place inside it.
 */
const MENU = cn(
  'absolute top-[calc(100%+6px)] right-0 z-[6] grid min-w-[200px] gap-0.5 rounded-[12px] border-2 border-outline bg-surface p-1.5 [box-shadow:var(--shadow-poster)]',
  'data-[up]:top-auto data-[up]:bottom-[calc(100%+6px)] phone:left-auto phone:max-w-[calc(100vw-32px)]',
  '[&_[data-ui~=button]]:w-full [&_[data-ui~=button]]:justify-start [&_[data-ui~=button]]:border-transparent [&_[data-ui~=button]]:bg-transparent [&_[data-ui~=button]]:shadow-none [&_[data-ui~=button]:hover]:bg-subtle [&_[data-ui~=button]:hover]:[box-shadow:none] [&_[data-ui~=button]:hover]:[transform:none] phone:[&_[data-ui~=button]]:min-h-10',
  '[&_[data-skip]]:grid [&_[data-skip-ask]]:static [&_[data-skip-ask]]:w-auto [&_[data-skip-ask]]:border-0 [&_[data-skip-ask]]:px-2 [&_[data-skip-ask]]:pt-1 [&_[data-skip-ask]]:pb-1.5 [&_[data-skip-ask]]:shadow-none',
  '[&_[data-skip-ask]_[data-ui~=actions]_[data-ui~=button]]:w-auto [&_[data-skip-ask]_[data-ui~=actions]_[data-ui~=button]]:border-border [&_[data-skip-ask]_[data-ui~=actions]_[data-ui~=button]:not([data-ui~=secondary])]:bg-primary [&_[data-skip-ask]_[data-ui~=actions]_[data-ui~=button]:not([data-ui~=secondary])]:text-[color:var(--on-primary)]',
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
  // Before paint: the menu opens above its button when the card or the screen would cut it off,
  // and when the card has room on neither side its row grows under the list (WI-178).
  useLayoutEffect(() => {
    if (!open || !always || !toggle.current || !list.current) return;
    const menu = list.current;
    const { up, grow } = menuPlacement(toggle.current, menu);
    setUp(up);
    // Sideways too: never past the card's edge (a phone's ⋯ at the start of its line).
    menu.style.translate = '';
    const dx = menuShift(toggle.current, menu);
    if (dx) menu.style.translate = `${dx}px 0`;
    if (!grow) return;
    const row = root.current?.closest<HTMLElement>('li') ?? null;
    if (!row) return;
    const pad = parseFloat(getComputedStyle(row).paddingBottom) || 0;
    row.style.paddingBottom = `${pad + grow}px`;
    return () => {
      row.style.paddingBottom = '';
    };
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
        {...buttonProps(
          { variant: 'secondary', size: always ? 'small' : undefined },
          always
            ? // The row's quiet "⋯": no box, the meta ink, a 40px target on a phone.
              'min-h-7 border-0 bg-transparent bg-none px-1 py-0 text-meta hover:text-primary phone:min-h-10 phone:min-w-10'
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
        {...buttonProps({
          variant: 'secondary',
          size: small ? 'small' : undefined,
        })}
        onClick={() => setAsking(true)}
      >
        Skip<span className="sr-only">: {title}</span>
      </button>
    );
  return (
    <span className="relative inline-flex" data-skip>
      <button
        type="button"
        {...buttonProps({
          variant: 'secondary',
          size: small ? 'small' : undefined,
        })}
        aria-expanded="true"
        onClick={() => setAsking(false)}
      >
        Skip<span className="sr-only">: {title}</span>
      </button>
      <span
        className="absolute top-[calc(100%+6px)] right-0 z-[6] grid w-[260px] gap-2 rounded-[12px] border-2 border-outline bg-surface p-2.5 [box-shadow:var(--shadow-poster)]"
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
        <span className={ui(ACTIONS, 'flex gap-1.5')} data-ui="actions">
          <button
            {...buttonProps({ size: 'small' })}
            name="action"
            value="skip"
          >
            Skip goal<span className="sr-only">: {title}</span>
          </button>
          <button
            type="button"
            {...buttonProps({ variant: 'secondary', size: 'small' })}
            onClick={() => setAsking(false)}
          >
            Keep
          </button>
        </span>
      </span>
    </span>
  );
}
