import { ui } from '@/components/ui/classes';
import { cn } from '@/lib/utils';

/** The mark: 64 by 32 (54 by 28 on a phone); twice that over the sign-in card. */
const MARK =
  'look:h-8 look:w-16 look:shrink-0 look:phone:h-7 look:phone:w-[54px]';
const MARK_STACKED = 'look:h-14 look:w-28 look:phone:h-14 look:phone:w-28';
/** The mark and the name on one line in the ink. */
const LOGO = 'look:inline-flex look:items-center look:gap-3 look:text-ink';
/** The name in the interface face, tight. */
const NAME =
  'look:font-ui look:text-[24px] look:leading-none look:font-semibold look:tracking-[-0.04em] look:phone:text-[22px]';
/** Provisional mark: replace with supplied SVG artwork when available. */
export function BrandMark({ className = '' }: { className?: string }) {
  return (
    <svg
      className={ui(MARK, className)}
      viewBox="0 0 112 56"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="29" cy="28" r="22" stroke="currentColor" strokeWidth="6" />
      <circle
        cx="56"
        cy="28"
        r="22"
        stroke="var(--brand-accent)"
        strokeWidth="6"
      />
      <circle cx="83" cy="28" r="22" stroke="currentColor" strokeWidth="6" />
      <path
        d="M 46.9 15.2 A 22 22 0 0 1 46.9 40.8"
        stroke="currentColor"
        strokeWidth="6"
      />
    </svg>
  );
}
/** Neutral text fallback, not a recreation of the supplied wordmark. */
export function BrandLogo({ stacked = false }: { stacked?: boolean }) {
  return (
    <span
      className={cn(LOGO, stacked && 'look:flex-col look:gap-4')}
      role="img"
      aria-label="Silsila"
    >
      <BrandMark className={stacked ? MARK_STACKED : ''} />
      <span
        className={ui(
          NAME,
          stacked && 'look:text-[32px] look:phone:text-[32px]',
        )}
        aria-hidden="true"
      >
        Silsila
      </span>
    </span>
  );
}
