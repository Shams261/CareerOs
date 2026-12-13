'use client';
import { useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { buttonProps } from '@/components/ui/button-class';

/**
 * The rest of a long Your move list (WI-174, the owner's choice after the walk-through): the
 * first three are shown, the rest wait behind "Show 7 more". The rows stay in the page, hidden,
 * so the live search still finds them (`JobSearch` shows this list while words are typed).
 */
export function MoreRows({
  count,
  children,
}: {
  count: number;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div data-more-rows="" data-open={open ? '' : undefined} hidden={!open}>
        {children}
      </div>
      {!open && (
        <button
          type="button"
          {...buttonProps(
            { variant: 'link' },
            'mt-2 inline-flex items-center gap-1',
          )}
          data-more-button=""
          onClick={() => setOpen(true)}
        >
          Show {count} more
          <ChevronDown size={15} aria-hidden="true" />
        </button>
      )}
    </>
  );
}
