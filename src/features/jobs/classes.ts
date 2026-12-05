// Jobs' shared looks, for its pages and the application's sections (no Zod, no React).
// Widths: Tailwind's `max-[1101px]` means "below 1101px", the old rules' "up to 1100px".

/** A rail card's head: its heading, and a link beside it when there is one. */
export const RAIL_HEAD =
  'mb-1 flex flex-col items-baseline justify-between gap-x-3 gap-y-2';
export const RAIL_HEADING = 'm-0 text-[18px] tracking-[-0.01em]';
/** A row between hairlines: the first of its list has none above it. */
export const HAIRLINE_ROW = 'border-t border-t-divider first:[border-top:0]';
