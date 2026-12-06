'use client';
import { useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { usePanelFocus } from '@/components/side-panel';
import { DISCLOSURE_LINK, DISCLOSURE_CHEVRON } from '@/components/ui/classes';

/**
 * Log time · Edit as two small toggles sharing one place in a block's modal (WI-068, WI-069).
 * The panel's `focus` ("log" from Log time, "edit" from Reschedule) opens that tab at once;
 * the Details button opens neither.
 */
export function DetailTabs({
  items,
}: {
  items: { key: string; label: string; content: ReactNode }[];
}) {
  const focus = usePanelFocus();
  const [chosen, setChosen] = useState<string | null>(focus);
  const active = items.find((item) => item.key === chosen) ?? null;
  return (
    <div className="mt-3">
      <div className="flex flex-wrap gap-x-5 gap-y-1">
        {items.map((item) => (
          <button
            type="button"
            key={item.key}
            className={DISCLOSURE_LINK}
            aria-expanded={chosen === item.key}
            onClick={() => setChosen(chosen === item.key ? null : item.key)}
          >
            {item.label}
            <ChevronDown
              size={14}
              aria-hidden="true"
              className={DISCLOSURE_CHEVRON}
            />
          </button>
        ))}
      </div>
      {active && (
        <div
          className="mt-2.5"
          data-panel-focus={active.key}
          tabIndex={-1}
          key={active.key}
        >
          {active.content}
        </div>
      )}
    </div>
  );
}
