import { MUTED, ui } from '@/components/ui/classes';
import { cn } from '@/lib/utils';
// Grill Me's and Listen's shared looks (no Zod, no React).

/** A study tool's column: headings and paragraphs close together, buttons at their own width. */
export const GRILL =
  'grid gap-3.5 [:where(&_[data-ui~=button])]:justify-self-start [:where(&_h3)]:m-0 [:where(&_h3:focus)]:[outline:none] [:where(&_p)]:m-0 [:where(&>section)]:grid [:where(&>section)]:gap-2.5';
/** The model, the provider and the month's spend, one step larger than other meta text. */
export const GRILL_FACTS = ui(MUTED, 'text-[14px]');
/** A question, larger than the text around it. */
export const QUESTION = 'text-[18px] leading-[1.4]';
/** What a strong answer covers: a bulleted list on the second surface. */
export const POINTS =
  'm-0 grid list-disc gap-1.5 rounded-md bg-surface-2 py-3 pr-3.5 pl-[30px] focus-visible:[outline:2px_solid_var(--focus)] focus-visible:outline-offset-2';
/** The three self-marks in a row. */
export const MARKS = 'flex flex-wrap gap-2';
