'use client';
import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';
import { PLAIN_LIST, ui } from '@/components/ui/classes';

// Widths: Tailwind's `max-[1101px]` means "below 1101px", the old rules' "up to 1100px".
// The index stays in view beside the groups; as a pill row it stays at the top on the canvas.
const INDEX =
  'sticky top-6 max-[1101px]:top-0 max-[1101px]:z-[5] max-[1101px]:mx-[-4px] max-[1101px]:my-0 max-[1101px]:min-w-0 max-[1101px]:bg-canvas max-[1101px]:px-0 max-[1101px]:py-2';
// A column of links; the pill row scrolls sideways with no scrollbar.
const INDEX_LIST = ui(
  PLAIN_LIST,
  'm-0 flex flex-col gap-0.5 max-[1101px]:flex-row max-[1101px]:flex-nowrap max-[1101px]:gap-1.5 max-[1101px]:overflow-x-auto max-[1101px]:px-1 max-[1101px]:py-0 max-[1101px]:[scrollbar-width:none]',
);
const INDEX_LINK =
  'block rounded-sm px-3 py-2 text-[14px] max-[1101px]:rounded-pill max-[1101px]:border max-[1101px]:px-3 max-[1101px]:py-1.5 max-[1101px]:text-[13px] max-[1101px]:whitespace-nowrap';
// The group in view is tinted teal; the others grey when pointed at, and are white pills.
const INDEX_ON =
  'bg-primary-soft font-semibold text-primary max-[1101px]:border-primary';
const INDEX_OTHER =
  'font-medium text-ink-2 hover:bg-subtle max-[1101px]:border-border max-[1101px]:bg-surface max-[1101px]:hover:bg-subtle';

/**
 * The left index of Settings (WI-018): one link per group, the group in view marked as
 * current. On phones it is a row of pills above the groups.
 */
export function SettingsIndex({
  sections,
}: {
  sections: { id: string; label: string }[];
}) {
  const [current, setCurrent] = useState<string | null>(null);
  useEffect(() => {
    const els = sections
      .map((s) => document.getElementById(s.id))
      .filter((el): el is HTMLElement => !!el);
    if (!els.length || typeof IntersectionObserver === 'undefined') return;
    const visible = new Map<string, number>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries)
          if (e.isIntersecting) visible.set(e.target.id, e.intersectionRatio);
          else visible.delete(e.target.id);
        const top = sections.find((s) => visible.has(s.id));
        if (top) setCurrent(top.id);
      },
      { rootMargin: '-10% 0px -60% 0px', threshold: [0, 0.2, 0.5] },
    );
    els.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [sections]);
  return (
    <nav className={INDEX} aria-label="Settings sections">
      <ul className={INDEX_LIST}>
        {sections.map((s) => (
          <li key={s.id}>
            <a
              href={`#${s.id}`}
              className={cn(
                INDEX_LINK,
                current === s.id ? INDEX_ON : INDEX_OTHER,
              )}
              aria-current={current === s.id ? 'location' : undefined}
            >
              {s.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
