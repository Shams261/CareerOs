'use client';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { buttonProps } from '@/components/ui/button-class';
import { DISCLOSURE_CHEVRON } from '@/components/ui/classes';

/** More shows below 1100px wide, and at every width in a page head. */
const TOGGLE =
  'look:hidden look:max-[1100px]:inline-flex look:[:is(.today-head,.page-head)_&]:inline-flex';
// A secondary button in the list: as tall as a row, a little larger.
const LIST_BUTTONS =
  'look:[&_[data-ui~=button][data-ui~=secondary]]:min-h-11 look:[&_[data-ui~=button][data-ui~=secondary]]:px-[18px] look:[&_[data-ui~=button][data-ui~=secondary]]:py-0 look:[&_[data-ui~=button][data-ui~=secondary]]:text-[15px]';
// In a page head every item, a header link or a button, reads as a row of the menu.
const HEAD_ROWS =
  'look:[:is(.today-head,.page-head)_&_[data-ui~=today-util]]:flex look:[:is(.today-head,.page-head)_&_[data-ui~=today-util]]:items-center look:[:is(.today-head,.page-head)_&_[data-ui~=today-util]]:justify-start look:[:is(.today-head,.page-head)_&_[data-ui~=today-util]]:gap-1.5 look:[:is(.today-head,.page-head)_&_[data-ui~=today-util]]:w-full look:[:is(.today-head,.page-head)_&_[data-ui~=today-util]]:min-h-10 look:[:is(.today-head,.page-head)_&_[data-ui~=today-util]]:m-0 look:[:is(.today-head,.page-head)_&_[data-ui~=today-util]]:px-3 look:[:is(.today-head,.page-head)_&_[data-ui~=today-util]]:py-2 look:[:is(.today-head,.page-head)_&_[data-ui~=today-util]]:[border:0] look:[:is(.today-head,.page-head)_&_[data-ui~=today-util]]:rounded-[8px] look:[:is(.today-head,.page-head)_&_[data-ui~=today-util]]:bg-transparent look:[:is(.today-head,.page-head)_&_[data-ui~=today-util]]:[box-shadow:none] look:[:is(.today-head,.page-head)_&_[data-ui~=today-util]]:text-ink look:[:is(.today-head,.page-head)_&_[data-ui~=today-util]]:text-[15px] look:[:is(.today-head,.page-head)_&_[data-ui~=today-util]]:font-medium look:[:is(.today-head,.page-head)_&_[data-ui~=today-util]]:text-left look:[:is(.today-head,.page-head)_&_[data-ui~=today-util]]:no-underline look:[:is(.today-head,.page-head)_&_[data-ui~=today-util]:hover]:bg-subtle look:[:is(.today-head,.page-head)_&_[data-ui~=today-util]:hover]:text-ink look:[:is(.today-head,.page-head)_&_[data-ui~=button][data-ui~=secondary]]:flex look:[:is(.today-head,.page-head)_&_[data-ui~=button][data-ui~=secondary]]:items-center look:[:is(.today-head,.page-head)_&_[data-ui~=button][data-ui~=secondary]]:justify-start look:[:is(.today-head,.page-head)_&_[data-ui~=button][data-ui~=secondary]]:gap-1.5 look:[:is(.today-head,.page-head)_&_[data-ui~=button][data-ui~=secondary]]:w-full look:[:is(.today-head,.page-head)_&_[data-ui~=button][data-ui~=secondary]]:min-h-10 look:[:is(.today-head,.page-head)_&_[data-ui~=button][data-ui~=secondary]]:m-0 look:[:is(.today-head,.page-head)_&_[data-ui~=button][data-ui~=secondary]]:px-3 look:[:is(.today-head,.page-head)_&_[data-ui~=button][data-ui~=secondary]]:py-2 look:[:is(.today-head,.page-head)_&_[data-ui~=button][data-ui~=secondary]]:[border:0] look:[:is(.today-head,.page-head)_&_[data-ui~=button][data-ui~=secondary]]:rounded-[8px] look:[:is(.today-head,.page-head)_&_[data-ui~=button][data-ui~=secondary]]:bg-transparent look:[:is(.today-head,.page-head)_&_[data-ui~=button][data-ui~=secondary]]:[box-shadow:none] look:[:is(.today-head,.page-head)_&_[data-ui~=button][data-ui~=secondary]]:text-ink look:[:is(.today-head,.page-head)_&_[data-ui~=button][data-ui~=secondary]]:text-[15px] look:[:is(.today-head,.page-head)_&_[data-ui~=button][data-ui~=secondary]]:font-medium look:[:is(.today-head,.page-head)_&_[data-ui~=button][data-ui~=secondary]]:text-left look:[:is(.today-head,.page-head)_&_[data-ui~=button][data-ui~=secondary]]:no-underline look:[:is(.today-head,.page-head)_&_[data-ui~=button][data-ui~=secondary]:hover]:bg-subtle look:[:is(.today-head,.page-head)_&_[data-ui~=button][data-ui~=secondary]:hover]:text-ink';

/** Header utilities behind one labelled More button at every width (WI-063); shared by every page head since WI-139. */
export function UtilityMenu({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  // Closes on Escape and on a click outside, like the other menus.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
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
    <div ref={box} className={`today-utils${open ? ' is-open' : ''}`}>
      <button
        type="button"
        {...buttonProps(
          { variant: 'secondary', size: 'small', hook: 'today-utils-toggle' },
          TOGGLE,
        )}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
      >
        More
        <ChevronDown
          size={14}
          aria-hidden="true"
          className={DISCLOSURE_CHEVRON}
        />
      </button>
      {/* Choosing an item (it opens a panel or a form) closes the menu. */}
      <div
        id={id}
        className={`today-utils-items ${LIST_BUTTONS} ${HEAD_ROWS}`}
        onClick={(e) => {
          if ((e.target as HTMLElement).closest('button, a')) setOpen(false);
        }}
      >
        {children}
      </div>
    </div>
  );
}
