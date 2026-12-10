// Rumi's shared looks, for the chat, its cards, the mascot and the round button (no Zod, no React).
// Widths: Tailwind's `max-[901px]` means "below 901px", the old rules' "up to 900px".
// A rule for a tag inside an element is written `[:where(&_p)]:`: it weighs nothing, so a class
// on that tag still wins, as it did.

/** An eyelid over an open eye: shut for a moment every few seconds, faster while Rumi works. */
export const LID =
  "pointer-events-none absolute rounded-[50%] [transform:scaleY(0)] after:absolute after:top-[44%] after:right-[12%] after:left-[12%] after:h-[12%] after:min-h-px after:rounded-[999px] after:bg-[rgb(196_247_232)] after:[box-shadow:0_0_3px_rgb(127_245_222)] after:content-[''] group-hover/fab:opacity-0 group-focus-visible/fab:opacity-0 motion-safe:animate-[rumi-lid_5.2s_ease-in-out_infinite] motion-safe:group-data-[state=busy]/mark:[animation-duration:2.4s] [[data-ui~=nav]_&]:animate-none!";

/** Rumi's head as an icon; it bobs while Rumi reads or writes. */
export const MARK =
  'group/mark relative inline-block shrink-0 align-middle motion-safe:data-[state=busy]:animate-[rumi-bob_0.9s_ease-in-out_infinite_alternate]';
/** A head fills its icon, feet on the bottom edge. */
const MARK_IMAGE =
  'absolute inset-0 h-full w-full object-contain object-[50%_100%]';
/** On the round button the open-eyed head gives way to the happy one under the pointer. */
export const MARK_OPEN = `${MARK_IMAGE} group-hover/fab:opacity-0 group-focus-visible/fab:opacity-0`;
export const MARK_HAPPY = `${MARK_IMAGE} opacity-0 group-hover/fab:opacity-100 group-focus-visible/fab:opacity-100`;
/** The × on the round button while the drawer is open: the same in light and dark. */
export const MARK_BADGE =
  'absolute -top-[3px] -right-[6px] grid h-[22px] w-[22px] place-items-center rounded-[50%] border-2 border-[rgb(255_255_255)] bg-[rgb(27_26_22)] text-[15px] leading-none font-bold text-[rgb(255_255_255)]';

/** A pose's tile: cream with a floor shadow under the feet, sized from the tile's own width. */
export const POSE =
  "relative isolate box-border inline-block shrink-0 rounded-[clamp(10px,calc(var(--pose,120px)*0.16),22px)] bg-[linear-gradient(180deg,var(--rumi-tile-top),var(--rumi-tile-bottom))] [padding:calc(var(--pose,120px)*0.09)_calc(var(--pose,120px)*0.1)_calc(var(--pose,120px)*0.08)] leading-[0] after:absolute after:right-[24%] after:bottom-[6%] after:left-[24%] after:z-[-1] after:h-[7%] after:rounded-[50%] after:bg-[radial-gradient(closest-side,var(--rumi-floor),transparent)] after:content-['']";
/** The figure moves on its tile, from its feet, by the pose's own motion. */
export const POSE_FIGURE =
  'relative block origin-[50%_100%] motion-safe:data-[motion=bob]:animate-[rumi-bob_1.4s_ease-in-out_infinite_alternate] motion-safe:data-[motion=breathe]:animate-[rumi-breathe_3.6s_ease-in-out_infinite_alternate] motion-safe:data-[motion=float]:animate-[rumi-float_3.2s_ease-in-out_infinite_alternate] motion-safe:data-[motion=sleep]:animate-[rumi-breathe_5s_ease-in-out_infinite_alternate] motion-safe:data-[motion=sway]:animate-[rumi-pose-sway_2.6s_ease-in-out_infinite_alternate]';
/** The three z of a sleeping pose, each a little larger and later than the one before. */
export const ZZZ =
  'absolute top-[6%] right-[8%] flex items-end gap-px text-[13px] leading-none font-bold text-primary';
const Z = 'not-italic opacity-75 motion-safe:opacity-0';
export const ZZZ_LETTERS = [
  `${Z} motion-safe:animate-[rumi-zzz_3s_ease-out_infinite]`,
  `${Z} text-[1.2em] motion-safe:animate-[rumi-zzz_3s_ease-out_1s_infinite]`,
  `${Z} text-[1.45em] motion-safe:animate-[rumi-zzz_3s_ease-out_2s_infinite]`,
] as const;

/** A card inside an answer: a plan, a line to keep, a bigger change. */
export const CARD =
  'mt-1 grid gap-2.5 rounded-md border border-border bg-surface-2 px-3.5 py-3';
export const CARD_HEAD = 'm-0 flex items-baseline gap-2.5 font-semibold';
export const CARD_ACTIONS = 'flex flex-wrap gap-2';
export const CARD_DONE = 'm-0 text-[14px]';
/** A quiet line under a title: a block's reason, what was left out, a card's second line. */
export const CARD_REASON = 'm-0 text-[14px] text-ink-2';
/** A plan's row: the time, the block, and its × while the card is open; stacked on a phone. */
export const PLAN_ROW =
  'grid grid-cols-[96px_minmax(0,1fr)] gap-2.5 phone:grid-cols-[minmax(0,1fr)] phone:gap-0.5';
export const PLAN_ROW_OPEN =
  'grid grid-cols-[96px_minmax(0,1fr)_auto] gap-2.5 phone:grid-cols-[minmax(0,1fr)_auto] phone:gap-0.5';
export const PLAN_TIME = 'font-semibold tabular-nums';
export const PLAN_MAIN = 'grid min-w-0 gap-0.5 [overflow-wrap:anywhere]';
export const PLAN_KIND = 'font-normal text-ink-2';
/** The × that leaves a block out; on a phone it sits beside both lines. */
export const PLAN_REMOVE =
  'inline-grid h-8 w-8 cursor-pointer place-items-center rounded-sm [border:0] bg-transparent text-meta hover:bg-subtle hover:text-ink phone:col-start-2 phone:row-[1/span_2] phone:h-11 phone:w-11';
/** A small field on a card, its label above it. */
export const PLAN_LABEL = 'm-0 grid gap-0.5 text-[13px]';
/** Curly quotation marks around the owner's own words. */
export const QUOTED = "[quotes:'“'_'”']";
