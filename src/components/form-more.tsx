'use client';
import { useId, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { DISCLOSURE_LINK, DISCLOSURE_CHEVRON } from '@/components/ui/classes';

/**
 * The less-used fields of a form behind one "More" link (WI-018). The fields stay mounted
 * while hidden, so their defaults still submit and a kept draft still lands in them.
 */
export function FormMore({
  label = 'More',
  defaultOpen = false,
  children,
}: {
  label?: string;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  return (
    <div className="look:mt-3">
      <button
        type="button"
        className={DISCLOSURE_LINK}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
      >
        {label}
        <ChevronDown
          size={14}
          aria-hidden="true"
          className={DISCLOSURE_CHEVRON}
        />
      </button>
      <div
        id={id}
        className="look:mt-2 look:[border-top:1px_solid_var(--border-subtle)] look:pt-2"
        hidden={!open}
      >
        {children}
      </div>
    </div>
  );
}
