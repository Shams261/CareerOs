// Practice's shared looks, for its server pages and its client lists alike (no Zod, no React).
// Widths: Tailwind's `max-[1101px]` means "below 1101px", the old rules' "up to 1100px".
// Hover is written `[&:hover]:` here: Tailwind's `hover:` skips touch screens, where the old
// rules still showed on the element last tapped.

/** A problem's or a topic's name on one line, cut with an ellipsis; a pill may sit beside it. */
export const PROBLEM_TITLE =
  'inline-flex items-center gap-2 overflow-hidden font-medium text-ellipsis whitespace-nowrap text-ink';
/** The same name as a link. */
export const PROBLEM_LINK = `${PROBLEM_TITLE} [&:hover]:underline [&:hover]:underline-offset-4`;
/** Practice's chips speak in sentence case, like the dates beside them (WI-093). */
export const PRACTICE_PILL =
  'px-2 py-[3px] text-[12px] tracking-[0] normal-case';
