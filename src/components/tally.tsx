import { cn } from '@/lib/utils';

/**
 * "3 of 4 done" on a row or a section's head (WI-184, the owner's ask of 2026-12-20: the count
 * read too light to tell where a part stands). The number done is bold; a count that has begun
 * is ink, one not begun stays quiet, a full one is green with a tick.
 */
export function Tally({
  done,
  total,
  word = 'done',
  className,
}: {
  done: number;
  total: number;
  /** "done", "solved". */
  word?: string;
  className?: string;
}) {
  const full = total > 0 && done >= total;
  return (
    <span
      data-ui="tally"
      data-full={full || undefined}
      className={cn(
        'text-[13px] whitespace-nowrap tabular-nums',
        full
          ? 'font-semibold text-success-text'
          : done > 0
            ? 'font-medium text-ink'
            : 'font-medium text-ink-2',
        className,
      )}
    >
      <b className="text-[14.5px] font-bold">{done}</b> of {total} {word}
      {full && <span aria-hidden="true"> ✓</span>}
    </span>
  );
}
