'use client';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { buttonProps } from '@/components/ui/button-class';
import { DISCLOSURE_CHEVRON } from '@/components/ui/classes';

/** More shows below 1100px wide, and at every width in a page head. */
const TOGGLE =
  'look:hidden look:max-[1100px]:inline-flex look:[:is([data-ui~=today-head],[data-ui~=page-head])_&]:inline-flex';
// A secondary button in the list: as tall as a row, a little larger.
const LIST_BUTTONS =
  'look:[&_[data-ui~=button][data-ui~=secondary]]:min-h-11 look:[&_[data-ui~=button][data-ui~=secondary]]:px-[18px] look:[&_[data-ui~=button][data-ui~=secondary]]:py-0 look:[&_[data-ui~=button][data-ui~=secondary]]:text-[15px]';
// In a page head every item, a header link or a button, reads as a row of the menu.
const HEAD_ROWS =
  'look:[:is([data-ui~=today-head],[data-ui~=page-head])_&_[data-ui~=today-util]]:flex look:[:is([data-ui~=today-head],[data-ui~=page-head])_&_[data-ui~=today-util]]:items-center look:[:is([data-ui~=today-head],[data-ui~=page-head])_&_[data-ui~=today-util]]:justify-start look:[:is([data-ui~=today-head],[data-ui~=page-head])_&_[data-ui~=today-util]]:gap-1.5 look:[:is([data-ui~=today-head],[data-ui~=page-head])_&_[data-ui~=today-util]]:w-full look:[:is([data-ui~=today-head],[data-ui~=page-head])_&_[data-ui~=today-util]]:min-h-10 look:[:is([data-ui~=today-head],[data-ui~=page-head])_&_[data-ui~=today-util]]:m-0 look:[:is([data-ui~=today-head],[data-ui~=page-head])_&_[data-ui~=today-util]]:px-3 look:[:is([data-ui~=today-head],[data-ui~=page-head])_&_[data-ui~=today-util]]:py-2 look:[:is([data-ui~=today-head],[data-ui~=page-head])_&_[data-ui~=today-util]]:[border:0] look:[:is([data-ui~=today-head],[data-ui~=page-head])_&_[data-ui~=today-util]]:rounded-[8px] look:[:is([data-ui~=today-head],[data-ui~=page-head])_&_[data-ui~=today-util]]:bg-transparent look:[:is([data-ui~=today-head],[data-ui~=page-head])_&_[data-ui~=today-util]]:[box-shadow:none] look:[:is([data-ui~=today-head],[data-ui~=page-head])_&_[data-ui~=today-util]]:text-ink look:[:is([data-ui~=today-head],[data-ui~=page-head])_&_[data-ui~=today-util]]:text-[15px] look:[:is([data-ui~=today-head],[data-ui~=page-head])_&_[data-ui~=today-util]]:font-medium look:[:is([data-ui~=today-head],[data-ui~=page-head])_&_[data-ui~=today-util]]:text-left look:[:is([data-ui~=today-head],[data-ui~=page-head])_&_[data-ui~=today-util]]:no-underline look:[:is([data-ui~=today-head],[data-ui~=page-head])_&_[data-ui~=today-util]:hover]:bg-subtle look:[:is([data-ui~=today-head],[data-ui~=page-head])_&_[data-ui~=today-util]:hover]:text-ink look:[:is([data-ui~=today-head],[data-ui~=page-head])_&_[data-ui~=button][data-ui~=secondary]]:flex look:[:is([data-ui~=today-head],[data-ui~=page-head])_&_[data-ui~=button][data-ui~=secondary]]:items-center look:[:is([data-ui~=today-head],[data-ui~=page-head])_&_[data-ui~=button][data-ui~=secondary]]:justify-start look:[:is([data-ui~=today-head],[data-ui~=page-head])_&_[data-ui~=button][data-ui~=secondary]]:gap-1.5 look:[:is([data-ui~=today-head],[data-ui~=page-head])_&_[data-ui~=button][data-ui~=secondary]]:w-full look:[:is([data-ui~=today-head],[data-ui~=page-head])_&_[data-ui~=button][data-ui~=secondary]]:min-h-10 look:[:is([data-ui~=today-head],[data-ui~=page-head])_&_[data-ui~=button][data-ui~=secondary]]:m-0 look:[:is([data-ui~=today-head],[data-ui~=page-head])_&_[data-ui~=button][data-ui~=secondary]]:px-3 look:[:is([data-ui~=today-head],[data-ui~=page-head])_&_[data-ui~=button][data-ui~=secondary]]:py-2 look:[:is([data-ui~=today-head],[data-ui~=page-head])_&_[data-ui~=button][data-ui~=secondary]]:[border:0] look:[:is([data-ui~=today-head],[data-ui~=page-head])_&_[data-ui~=button][data-ui~=secondary]]:rounded-[8px] look:[:is([data-ui~=today-head],[data-ui~=page-head])_&_[data-ui~=button][data-ui~=secondary]]:bg-transparent look:[:is([data-ui~=today-head],[data-ui~=page-head])_&_[data-ui~=button][data-ui~=secondary]]:[box-shadow:none] look:[:is([data-ui~=today-head],[data-ui~=page-head])_&_[data-ui~=button][data-ui~=secondary]]:text-ink look:[:is([data-ui~=today-head],[data-ui~=page-head])_&_[data-ui~=button][data-ui~=secondary]]:text-[15px] look:[:is([data-ui~=today-head],[data-ui~=page-head])_&_[data-ui~=button][data-ui~=secondary]]:font-medium look:[:is([data-ui~=today-head],[data-ui~=page-head])_&_[data-ui~=button][data-ui~=secondary]]:text-left look:[:is([data-ui~=today-head],[data-ui~=page-head])_&_[data-ui~=button][data-ui~=secondary]]:no-underline look:[:is([data-ui~=today-head],[data-ui~=page-head])_&_[data-ui~=button][data-ui~=secondary]:hover]:bg-subtle look:[:is([data-ui~=today-head],[data-ui~=page-head])_&_[data-ui~=button][data-ui~=secondary]:hover]:text-ink';

// Every menu sits in a page head (`today-head` or `page-head`): the row's parts at its right, on a
// phone at their own width. A Practice head on a phone hangs the list from More's right edge.
const BOX =
  'look:flex look:flex-wrap look:items-center look:gap-2 look:[[data-ui~=page-head]_&]:relative look:phone:flex-[0_0_auto] look:phone:justify-end look:phone:[[data-ui~=roadmap-head]_&]:order-2';
// The list stays shut until More opens it under the head's row, as a floating card.
const LIST =
  'look:flex-wrap look:max-[1100px]:basis-full look:[&:not([data-open])]:hidden look:[&:not([data-open])]:items-center look:[&:not([data-open])]:gap-2.5 look:data-open:absolute look:data-open:top-[calc(100%+6px)] look:data-open:right-0 look:data-open:z-20 look:data-open:flex look:data-open:min-w-60 look:data-open:flex-col look:data-open:items-stretch look:data-open:gap-1.5 look:data-open:rounded-[12px] look:data-open:border look:data-open:border-border look:data-open:bg-surface look:data-open:p-3 look:data-open:[box-shadow:var(--shadow-md)] look:phone:data-open:left-0 look:phone:data-open:[[data-ui~=practice-head]_&]:left-auto';

/** Header utilities behind one labelled More button at every width (WI-063); shared by every page head since WI-139. */
export function UtilityMenu({
  children,
  label,
}: {
  children: ReactNode;
  /**
   * The button's name for assistive tech when "More" alone would be ambiguous (WI-158, UX-10:
   * a phone also has the tab bar's More). It keeps the word More, so it still matches the label.
   */
  label?: string;
}) {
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
    <div ref={box} className={BOX}>
      <button
        type="button"
        {...buttonProps(
          { variant: 'secondary', size: 'small', hook: 'today-utils-toggle' },
          TOGGLE,
        )}
        aria-expanded={open}
        aria-controls={id}
        aria-label={label ? `More: ${label}` : undefined}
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
        className={`${LIST} ${LIST_BUTTONS} ${HEAD_ROWS}`}
        data-open={open || undefined}
        onClick={(e) => {
          if ((e.target as HTMLElement).closest('button, a')) setOpen(false);
        }}
      >
        {children}
      </div>
    </div>
  );
}
