// The roadmap's shared looks, for its week rows and an item's card (no Zod, no React).

/**
 * An item's state as a small pill: quiet, on (started or done) or due (a revision is waiting,
 * in the warning tone since WI-158: due is a fact, not an alarm).
 */
const BADGE =
  'inline-flex items-center gap-1.5 rounded-[999px] border font-semibold';
const BADGE_TONE = {
  quiet: 'border-border bg-surface-2 text-ink-2',
  on: 'border-primary-soft bg-primary-soft text-primary',
  due: 'border-warning-soft bg-warning-soft text-warning-text',
} as const;
// In a row it is small; in an item's foot it stands where the primary button would.
const BADGE_SIZE = {
  row: 'px-2.5 py-[3px] text-[12.5px]',
  foot: 'px-3.5 py-1.5 text-[14px]',
} as const;
export const statusBadgeClass = (
  tone: keyof typeof BADGE_TONE,
  size: keyof typeof BADGE_SIZE = 'row',
) => `${BADGE} ${BADGE_TONE[tone]} ${BADGE_SIZE[size]}`;
/** A chevron that turns over when its row opens; it does not turn where motion is reduced. */
export const CHEVRON =
  '[transition:transform_var(--motion-fast)_var(--motion-easing)] motion-reduce:[transition:none]';
export const CHEVRON_OPEN = '[transform:rotate(180deg)] text-primary';
/** A count that is due, in the warning ink. */
export const DUE_COUNT = 'font-bold text-warning-text';
