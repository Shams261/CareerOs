'use client';
import { useId, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import {
  DISCLOSURE_LINK,
  DISCLOSURE_CHEVRON,
  ui,
} from '@/components/ui/classes';

/**
 * Earlier, folded (WI-077): one line that opens the settled rows. The rows stay mounted while
 * hidden, so a chip for a folded block can still open that block's details.
 */
export function EarlierFold({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div data-part="fold" className="mx-0 mt-1 mb-2">
      <button
        type="button"
        className={ui(DISCLOSURE_LINK, 'text-[14px] text-ink-2')}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
      >
        {label}
        <ChevronDown
          size={14}
          aria-hidden="true"
          className={ui(DISCLOSURE_CHEVRON, 'ml-1')}
        />
      </button>
      <div id={id} hidden={!open} className="mt-1">
        {children}
      </div>
    </div>
  );
}
