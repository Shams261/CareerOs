// Jobs' shared looks, for its pages and the application's sections (no Zod, no React).
import { SECTION_HEADING } from '@/components/ui/classes';
// Widths: Tailwind's `max-[1101px]` means "below 1101px", the old rules' "up to 1100px".

/** A rail card's head: its heading, and a link beside it when there is one. */
export const RAIL_HEAD =
  'mb-1 flex flex-col items-baseline justify-between gap-x-3 gap-y-2';
export const RAIL_HEADING = 'm-0 text-[18px] tracking-[-0.01em]';
/**
 * A list's heading on Jobs (WI-161): bold words over a short teal rule, as on the redrawn pages;
 * the app's one section heading since WI-168 (the final audit's UX-8).
 */
export const LIST_HEADING = `${SECTION_HEADING} mb-1`;
