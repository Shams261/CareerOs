import { cn } from '@/lib/utils';

/*
 * The trail poster's small motifs (WI-170, ADR-045; the owner's choice of 2026-12-12: "chhote
 * motifs" on the pages beyond Home). Flat shapes from the `--scene-*` tokens, decoration only
 * (aria-hidden), so they follow dark mode and never carry meaning a reader needs.
 */

/** The sidebar's vignette: hills, a peak, the sun and a flag on the summit. */
export function SidebarVignette({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      // A low strip: the sky high above the flag is cut, so the sidebar stays short (1280x800).
      viewBox="0 0 240 110"
      preserveAspectRatio="xMidYMax slice"
      className={cn(
        'block aspect-[240/84] h-auto w-full shrink-0 overflow-hidden rounded-[14px]',
        className,
      )}
    >
      <rect width="240" height="110" rx="14" fill="var(--scene-sky)" />
      <circle cx="196" cy="40" r="13" fill="var(--scene-sun-ring)" />
      <circle cx="196" cy="40" r="8" fill="var(--scene-sun)" />
      <path
        d="M0,62 C40,50 80,56 120,52 C160,48 200,58 240,52 L240,110 L0,110Z"
        fill="var(--scene-far)"
      />
      <path d="M96,70 L140,30 L184,70Z" fill="var(--scene-peak)" />
      <path
        d="M140,30 L130,41 L137,39 L144,43 L150,41Z"
        fill="var(--scene-snow)"
      />
      <rect x="139" y="16" width="2.5" height="15" fill="var(--outline)" />
      <path d="M141.5,16 l13,4 l-13,4Z" fill="var(--route-deep)" />
      <path
        d="M0,80 C50,70 100,82 150,74 C190,68 220,76 240,72 L240,110 L0,110Z"
        fill="var(--scene-mid)"
      />
      <path
        d="M0,94 C60,86 120,98 180,90 C210,86 230,90 240,88 L240,110 L0,110Z"
        fill="var(--scene-near)"
      />
      <path
        d="M14,104 C50,96 70,88 104,84 C126,80 132,62 140,32"
        fill="none"
        stroke="var(--scene-path)"
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray="1 6"
      />
    </svg>
  );
}

/**
 * The week as a small summit, for Progress's "This week" card: the flag is planted (gold) once
 * every goal of the week is done, and waits (teal) until then.
 */
export function WeekSummit({
  reached,
  className,
}: {
  reached: boolean;
  className?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 96 64"
      className={cn('block h-16 w-24 flex-none', className)}
    >
      <path d="M2,62 L36,22 L58,46 L70,34 L94,62Z" fill="var(--scene-far)" />
      <path d="M20,62 L48,10 L76,62Z" fill="var(--scene-peak)" />
      <path d="M48,10 L41,23 L46,21 L51,25 L55,22Z" fill="var(--scene-snow)" />
      <rect x="47" y="-2" width="2.5" height="13" fill="var(--outline)" />
      <path
        d="M49.5,-2 l12,4 l-12,4Z"
        transform="translate(0 2)"
        fill={reached ? 'var(--gold)' : 'var(--route-deep)'}
      />
    </svg>
  );
}
