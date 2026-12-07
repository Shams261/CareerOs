import Link from 'next/link';
import type { ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

export type PhaseSection = {
  word: string;
  label: string;
  solved: number;
  total: number;
  open: boolean;
  href: string;
};

/**
 * The three phases as sections that open in place (WI-155), one at a time; never tabs. The open
 * one is in the address (`?phase=`), so Back and a refresh keep it. Each phase is a heading row
 * on the canvas: the chevron, the name, its count. The open one's heading is strong (ink, the
 * chevron turned in teal, a short teal rule under the name) and its patterns sit on the white
 * card right under it; closed phases are quiet rows. No tint over a whole section.
 */
export function PhaseSections({
  phases,
  children,
}: {
  phases: PhaseSection[];
  /** The open phase's patterns. */
  children: ReactNode;
}) {
  return (
    <div className="mb-6 grid" data-ui="practice-phases">
      {phases.map((ph) => (
        <section
          key={ph.word}
          aria-labelledby={`phase-${ph.word}`}
          data-phase={ph.word}
          data-open={ph.open || undefined}
          className="border-t border-t-border first:border-t-0"
        >
          <h2 id={`phase-${ph.word}`} className="m-0 text-[length:inherit]">
            <Link
              href={ph.href}
              prefetch={false}
              scroll={false}
              aria-expanded={ph.open}
              aria-controls={ph.open ? `phase-body-${ph.word}` : undefined}
              className={cn(
                'group flex min-h-14 items-center gap-3 rounded-md px-2 py-3 no-underline hover:bg-subtle phone:px-1',
                ph.open ? 'text-ink' : 'text-ink-2',
              )}
            >
              <ChevronDown
                size={18}
                aria-hidden="true"
                className={cn(
                  'flex-none [transition:transform_var(--motion-fast)_var(--motion-easing)]',
                  ph.open
                    ? 'text-primary'
                    : 'text-meta [transform:rotate(-90deg)]',
                )}
              />
              <span className="relative min-w-0 flex-1 font-display text-[22px] leading-tight font-semibold tracking-[-0.01em]">
                {ph.label}
                {ph.open && (
                  <span
                    aria-hidden="true"
                    className="absolute -bottom-1 left-0 h-0.5 w-6 rounded-pill bg-primary"
                  />
                )}
              </span>
              <span className="text-[13px] font-medium whitespace-nowrap text-ink-2 tabular-nums">
                {ph.solved} of {ph.total} solved
              </span>
            </Link>
          </h2>
          {ph.open && (
            <div id={`phase-body-${ph.word}`} className="pt-1 pb-5">
              {children}
            </div>
          )}
        </section>
      ))}
    </div>
  );
}
