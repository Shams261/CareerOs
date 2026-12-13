'use client';
import Link from 'next/link';
import { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * "Part 01 of 10 ⌄" on a part's page (WI-159, U): the roadmap's parts as links, the open one
 * ticked. Escape, a click outside or a choice closes it.
 */
export function PartMenu({
  label,
  parts,
}: {
  label: string;
  parts: { label: string; name: string; href: string; current: boolean }[];
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onDown = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onDown);
    };
  }, [open]);
  return (
    <div ref={box} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
        className="inline-flex min-h-10 cursor-pointer items-center gap-1 rounded-md border border-border bg-surface px-3 text-[14px] font-semibold text-ink tabular-nums hover:border-primary pointer-coarse:min-h-11"
      >
        {label}
        <ChevronDown
          size={15}
          aria-hidden="true"
          className={cn('text-meta', open && '[transform:rotate(180deg)]')}
        />
      </button>
      <ul
        id={id}
        hidden={!open}
        aria-label="Parts"
        className="absolute top-[calc(100%+6px)] left-0 z-30 m-0 max-h-[60vh] w-[min(360px,calc(100vw-32px))] list-none overflow-auto rounded-[12px] border-2 border-outline bg-surface p-1.5 [box-shadow:var(--shadow-poster)]"
      >
        {parts.map((p) => (
          <li key={p.href}>
            <Link
              prefetch={false}
              href={p.href}
              aria-current={p.current ? 'page' : undefined}
              onClick={() => setOpen(false)}
              className="grid min-h-10 grid-cols-[64px_minmax(0,1fr)_16px] items-center gap-2 rounded-[8px] px-3 py-2 text-[14.5px] text-ink no-underline hover:bg-subtle"
            >
              <span className="text-[13px] font-semibold text-ink-2 tabular-nums">
                {p.label}
              </span>
              <span
                className={cn(
                  '[overflow-wrap:anywhere]',
                  p.current && 'font-semibold',
                )}
              >
                {p.name}
              </span>
              {p.current && (
                <Check size={15} aria-hidden="true" className="text-primary" />
              )}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
