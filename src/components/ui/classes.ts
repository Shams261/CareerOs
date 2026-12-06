import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

/*
 * Shared looks used across pages, as Tailwind classes (no React, no Zod), for server and client
 * code alike. A rule for something inside is written `[:where(&_x)]:` when a class on that thing
 * should still win, as it did over the old hand-written rules.
 */

// Looks are merged without Tailwind Merge's rule that a font size replaces a line height:
// `text-[13px]` sets the size alone.
const twLook = extendTailwindMerge({
  override: { conflictingClassGroups: { 'font-size': [] } },
});
const merge = (...c: ClassValue[]) => twLook(clsx(c));

/**
 * A look, then the caller's own utilities. A look's classes carry the `look:` variant, the
 * sub-layer under the utilities (globals.css), so a caller's utility wins over it in every state,
 * as it did over the old hand-written rules.
 */
export function ui(look: string, ...extra: ClassValue[]) {
  return merge(look, ...extra);
}

/** A header utility in a page head's More list: a quieter, larger link than a link button. */
export const TODAY_UTIL =
  'look:mr-2 look:text-[16px] look:font-medium look:text-ink-2 look:no-underline look:hover:text-primary look:[&_svg]:align-[-0.1em]';

/** A row of a "⋯" menu: full width, left-aligned, tinted under the pointer. */
export const MENU_ITEM =
  'look:block look:min-h-10 look:w-full look:cursor-pointer look:rounded-[8px] look:[border:0] look:bg-transparent look:px-3 look:py-2 look:text-left look:text-[15px] look:font-medium look:text-ink look:[box-shadow:none] look:hover:bg-subtle look:focus-visible:[outline-offset:-2px] look:focus-visible:[outline:2px_solid_var(--focus-ring)]';
/** The destructive row of a menu. */
export const MENU_ITEM_DANGER = merge(MENU_ITEM, 'look:text-danger');

/** In a page head: secondary buttons 40px high and a little narrower; a row of actions flush. */
export const PAGE_HEAD_BUTTONS =
  'look:[&_[data-ui~=button][data-ui~=secondary]]:min-h-10 look:[&_[data-ui~=button][data-ui~=secondary]]:px-3.5 look:[&_[data-ui~=button][data-ui~=secondary]]:py-2 look:[&_[data-ui~=actions]]:m-0 look:[&_[data-ui~=actions]]:items-center look:[&>[data-ui~=disclosure]]:contents look:[&_[data-ui~=disclosure-panel]]:m-0 look:[&_[data-ui~=disclosure-panel]]:mt-2 look:[&_[data-ui~=disclosure-panel]]:basis-full look:[&_[data-ui~=disclosure-panel]]:rounded-lg look:[&_[data-ui~=disclosure-panel]]:[border:1px_solid_var(--border)] look:[&_[data-ui~=disclosure-panel]]:bg-surface look:[&_[data-ui~=disclosure-panel]]:p-6 look:[&_[data-ui~=disclosure-panel]]:[box-shadow:var(--shadow-sm)] look:phone:[&_[data-ui~=disclosure-panel]]:p-[18px]';

/** Meta text: the meta grey, 13px, airy lines. */
export const MUTED = 'look:text-[13px] look:leading-[1.7] look:text-meta';
/** A small label over a heading: 11px, spaced capitals, bold meta grey. */
export const EYEBROW =
  'look:text-[11px] look:font-bold look:tracking-[2px] look:text-meta look:uppercase look:[&_svg]:inline-block look:[&_svg]:align-[-0.15em]';

/** A disclosure that opens a card has no rule over its panel. */
const CARD_DISCLOSURE =
  'look:[&>[data-ui~=disclosure]:first-child>[data-ui~=disclosure-panel]]:[border-top:0] look:[&>[data-ui~=disclosure]:first-child>[data-ui~=disclosure-panel]]:pt-0';
/** A card: white, a hairline and a soft shadow, 24px in (18px on a phone); it rises in. */
export const CARD = `look:mb-6 look:rounded-lg look:border look:border-border look:bg-surface look:p-6 look:[box-shadow:var(--shadow-sm)] look:phone:p-[18px] look:motion-safe:animate-[silsila-rise_var(--motion-slow)_var(--motion-easing)_both] ${CARD_DISCLOSURE}`;
/** A flat section: a list on the canvas under a ruled heading, no box. */
export const CARD_FLAT = `look:mx-0 look:mt-2 look:mb-[34px] look:rounded-lg look:[border:0] look:bg-transparent look:p-0 look:[box-shadow:none] ${CARD_DISCLOSURE} look:[&>h2]:mb-1.5 look:[&>h2]:[border-bottom:1px_solid_var(--border)] look:[&>h2]:pb-2.5 look:[&>[data-ui~=section-head]]:mb-1.5 look:[&>[data-ui~=section-head]]:[border-bottom:1px_solid_var(--border)] look:[&>[data-ui~=section-head]]:pb-2.5 look:[&_[data-ui~=dsa-item]:last-child]:[border-bottom:0] look:[&_[data-ui~=note-row]:last-child]:[border-bottom:0]`;
/** The first-steps card: a teal top edge, the reading width, a larger heading. */
export const SETUP_CARD = `look:mb-6 look:rounded-lg look:border look:border-t-[3px] look:border-border look:border-t-primary look:bg-surface look:p-6 look:max-w-[var(--reading-max)] look:[box-shadow:var(--shadow-sm)] look:phone:p-[18px] look:motion-safe:animate-[silsila-rise_var(--motion-slow)_var(--motion-easing)_both] ${CARD_DISCLOSURE} look:[&_h2]:mb-2 look:[&_h2]:text-[24px] look:[&_h2]:tracking-[-0.02em] look:[&>p]:mb-[18px]`;

/** A list with no bullets or indent; its icons sit on the text line. */
export const PLAIN_LIST =
  'look:mx-0 look:my-2 look:list-none look:p-0 look:[&_svg]:inline-block look:[&_svg]:align-[-0.15em]';
/** An empty state: a dashed box with the meta grey's words. */
export const EMPTY =
  'look:rounded-[10px] look:border look:border-dashed look:border-border look:p-6 look:leading-[1.7] look:text-meta';
/** A small rounded tag on the white surface. */
export const CHIP =
  'look:inline-block look:rounded-[999px] look:border look:border-border look:bg-surface look:px-2.5 look:py-[3px] look:text-[12.5px] look:text-ink-2';
/** A line of facts: they wrap, 13px meta grey; its icons sit on the line. */
export const STATUS_LINE =
  'look:flex look:flex-wrap look:items-center look:gap-x-3.5 look:gap-y-2 look:text-[13px] look:text-meta look:[&_svg]:inline-block look:[&_svg]:align-[-0.15em]';
/** Practice's facts line: closer parts, a dot between them. */
export const PRACTICE_FACTS = merge(
  STATUS_LINE,
  "look:gap-x-2 look:gap-y-1.5 look:[&>span+span]:before:mr-2 look:[&>span+span]:before:content-['·']",
);
/** A section of a side panel; the second and later ones under a hairline. */
export const PANEL_SECTION =
  'look:[[data-ui~=panel-section]+&]:mt-6 look:[[data-ui~=panel-section]+&]:[border-top:1px_solid_var(--border-subtle)] look:[[data-ui~=panel-section]+&]:pt-5 look:[&_h3]:mx-0 look:[&_h3]:mt-0 look:[&_h3]:mb-2.5 look:[&_h3]:text-[16px]';
/** A panel's delete, set apart under a hairline. */
export const PANEL_DANGER =
  'look:mt-6 look:[border-top:1px_solid_var(--border-subtle)] look:pt-4';
/** A placeholder while a section streams in; its lines shimmer. */
export const SKELETON = 'look:grid look:min-h-24 look:gap-2.5';
export const SKELETON_LINE =
  'look:block look:h-3 look:rounded-[6px] look:bg-subtle look:motion-safe:animate-[silsila-shimmer_1.6s_ease-in-out_infinite]';
/** Undo beside a message: the message's own colour, bold, underlined. */
export const UNDO_LINK =
  'look:ml-2.5 look:cursor-pointer look:px-0.5 look:py-0 look:font-bold look:text-inherit look:underline look:underline-offset-3 look:disabled:cursor-wait look:disabled:opacity-60';
/** What Undo did, in its place. */
export const UNDO_RESULT = 'look:ml-2.5 look:font-medium';

/** A status tag: small spaced capitals on a tint; the tone only helps scanning. */
const PILL =
  'look:inline-block look:rounded-sm look:bg-subtle look:px-2 look:py-[5px] look:text-[11px] look:font-semibold look:tracking-[0.4px] look:text-ink-2 look:uppercase';
const PILL_TONES: Record<string, string> = {
  yellow: 'look:bg-warning-soft look:text-warning-text',
  warning: 'look:bg-warning-soft look:text-warning-text',
  red: 'look:bg-danger-soft look:text-danger',
  danger: 'look:bg-danger-soft look:text-danger',
  green: 'look:bg-success-soft look:text-success-text',
  success: 'look:bg-success-soft look:text-success-text',
  info: 'look:bg-info-soft look:text-info-text',
  priority: 'look:bg-primary-soft look:text-primary',
  cancelled: 'look:line-through look:opacity-75',
};
/** A pill in a tone (`success`, `warning`, `danger`, `info`, `priority`, `cancelled`), then the caller's own. */
export function pillClass(tone?: string | null, ...extra: string[]) {
  return merge(PILL, tone && PILL_TONES[tone], ...extra);
}

/** A row of buttons that wraps; on a phone a checkbox in it takes an equal share. */
export const ACTIONS =
  'look:mt-[13px] look:flex look:flex-wrap look:gap-1.5 look:phone:[&>label]:min-w-[130px] look:phone:[&>label]:flex-1';
/** A refusal or a warning beside the button: amber, 13px. */
export const FORM_MESSAGE =
  'look:mt-3 look:rounded-[10px] look:bg-warning-soft look:p-3 look:text-[13px] look:leading-[1.6] look:text-warning-text';
/** A success beside the button: a teal pill that rises in. */
export const FORM_SUCCESS =
  'look:mt-2.5 look:inline-flex look:items-center look:gap-1.5 look:rounded-pill look:bg-primary-soft look:px-3 look:py-[7px] look:text-[13px] look:font-semibold look:text-primary look:motion-safe:animate-[rise-in_320ms_var(--motion-easing)_both]';
/** Two fields to a row (one on a phone). */
export const FORM_GRID =
  'look:grid look:grid-cols-[1fr_1fr] look:gap-x-[18px] look:gap-y-0 look:phone:grid-cols-[1fr]';
/** A checkbox with its words on one line. */
export const CHECK = 'look:flex look:min-h-8 look:items-center look:gap-[9px]';
/**
 * The app's form: its fieldsets a grid of fields 16px apart, labels on their own lines, the
 * buttons at their own width. A fieldset's or a label's own look (chips, a tick box) still wins.
 */
export const DSA_FORM =
  'look:[:where(&_fieldset)]:mt-4 look:[:where(&_fieldset)]:grid look:[:where(&_fieldset)]:gap-4 look:[:where(&_label)]:block look:[&_[data-ui~=button]]:justify-self-start';
/** What an action will change, before it is confirmed. */
export const PREVIEW =
  'look:mt-4 look:rounded-sm look:border look:border-border look:bg-canvas look:p-4 look:[&_ul]:max-h-[300px] look:[&_ul]:list-disc look:[&_ul]:overflow-auto look:[&_ul]:pl-5 look:[&_ul]:text-[13px]';
/** A section's heading with its actions on the same line; they wrap under it when narrow. */
export const SECTION_HEAD =
  'look:mb-[18px] look:flex look:flex-wrap look:items-center look:justify-between look:gap-x-[18px] look:gap-y-3 look:[&_h2]:m-0 look:[&+[data-ui~=disclosure]>[data-ui~=disclosure-panel]]:[border-top:0] look:[&+[data-ui~=disclosure]>[data-ui~=disclosure-panel]]:pt-0';
/** A delete form inside a line of text: inline, no box, a little apart. */
export const INLINE_DELETE =
  'look:m-0 look:ml-1.5 look:inline-flex look:[border:0] look:p-0 look:align-middle look:[&_fieldset]:m-0 look:[&_fieldset]:ml-1.5 look:[&_fieldset]:inline-flex look:[&_fieldset]:[border:0] look:[&_fieldset]:p-0 look:[&_fieldset]:align-middle';
/** A review form's fields, 12px apart. */
export const REVIEW_FORM = 'look:[&>fieldset]:grid look:[&>fieldset]:gap-3';
/** A prep item: its tick box, words and buttons on one wrapping line. */
export const PREP_ITEM =
  'look:flex look:flex-wrap look:items-center look:justify-start look:gap-x-3 look:gap-y-1 look:px-0 look:py-[0.4rem] look:[overflow-wrap:anywhere] look:[&_form]:shrink-0 look:[&_input[type=checkbox]]:size-[22px] look:[&_input[type=checkbox]]:min-h-0 look:[&>[data-ui~=actions]]:m-0 look:[&>[data-ui~=actions]]:flex-wrap look:[&_svg]:inline-block look:[&_svg]:align-[-0.15em]';

/** A set of choices: no box of its own, the options side by side, its legend small and grey. */
const CHOICE_GROUP =
  'look:m-0 look:flex look:flex-wrap look:gap-2 look:border-0 look:p-0 look:[&_legend]:mb-1.5 look:[&_legend]:p-0 look:[&_legend]:text-[13px] look:[&_legend]:text-meta';
/** Choices as chips: the legend on its own line above them. */
export const CHIPS = `${CHOICE_GROUP} look:[&_legend]:w-full`;
/** One option as a box with its radio inside. */
export const CHOICE =
  'look:m-0 look:flex look:flex-[1_1_160px] look:cursor-pointer look:items-center look:gap-2.5 look:rounded-[10px] look:border look:border-border look:bg-surface look:px-3.5 look:py-3 look:[&_input]:h-4 look:[&_input[type=radio]]:accent-primary';
/** One option as a chip, teal once chosen; its radio small and in the app's accent. */
export const CHIP_CHOICE =
  'look:m-0 look:inline-flex look:w-auto look:flex-none look:cursor-pointer look:items-center look:gap-2.5 look:rounded-[999px] look:border look:border-border look:bg-surface look:px-3.5 look:py-2 look:has-[input:checked]:border-primary look:has-[input:checked]:bg-primary-soft look:has-[input:checked]:font-semibold look:has-[input:checked]:text-primary look:[&_input]:m-0 look:[&_input]:size-4 look:[&_input]:min-h-0 look:[&_input]:p-0 look:[&_input[type=radio]]:accent-primary';
/** The chosen option. */
export const CHOICE_ON =
  'look:border-primary look:bg-primary-soft look:font-semibold look:text-primary';

/** A text button that opens something in place: teal, underlined under the pointer and while open. */
export const DISCLOSURE_LINK =
  'look:inline-flex look:min-h-8 look:cursor-pointer look:items-center look:gap-1 look:p-0 look:text-[13px] look:font-semibold look:text-primary look:underline-offset-4 look:hover:underline look:aria-expanded:underline look:pointer-coarse:min-h-11';
/** The chevron after a disclosure's words; it turns over while open. */
export const DISCLOSURE_CHEVRON =
  'look:shrink-0 look:[transition:transform_var(--motion-fast)_var(--motion-easing)] look:[[aria-expanded=true]>&]:[transform:rotate(180deg)]';
/** What a disclosure opens: under a hairline, rising in. */
export const DISCLOSURE_PANEL =
  'look:mt-4 look:[border-top:1px_solid_var(--border-subtle)] look:pt-4 look:motion-safe:animate-[silsila-rise_var(--motion-normal)_var(--motion-easing)_both]';

/** Notes as the owner typed them: their line breaks kept, a long word broken. */
export const LEARNING_NOTES =
  'look:whitespace-pre-wrap look:[overflow-wrap:anywhere]';
/** One entry of a history, ruled off from the next. */
export const LEARNING_HISTORY =
  'look:[border-bottom:1px_solid_var(--border)] look:px-0 look:py-3';
/** A row of a simple list, ruled off; on a touch screen its link has a taller target. */
export const DSA_ITEM =
  'look:[border-bottom:1px_solid_var(--border)] look:px-0 look:py-[0.7rem] look:[overflow-wrap:anywhere] look:pointer-coarse:[&>[data-ui~=link]]:inline-block look:pointer-coarse:[&>[data-ui~=link]]:px-0 look:pointer-coarse:[&>[data-ui~=link]]:py-1.5 look:pointer-coarse:[[data-ui~=plain-list]_&_[data-ui~=link]]:inline-block look:pointer-coarse:[[data-ui~=plain-list]_&_[data-ui~=link]]:px-0 look:pointer-coarse:[[data-ui~=plain-list]_&_[data-ui~=link]]:py-1.5';
/** Filters side by side as wide as they fit, aligned on their fields. */
export const DSA_FILTERS =
  'look:grid look:grid-cols-[repeat(auto-fit,minmax(150px,1fr))] look:items-end look:gap-4';
/** Facts as a grid of label and value, the values bold. */
export const JOB_FACTS =
  'look:mx-0 look:my-3 look:grid look:grid-cols-[repeat(auto-fit,minmax(140px,1fr))] look:gap-x-4 look:gap-y-2.5 look:[&_dd]:mx-0 look:[&_dd]:mt-0.5 look:[&_dd]:mb-0 look:[&_dd]:font-semibold';
/** A note under a prep section: 13px, the secondary ink. */
export const PREP_NOTE = 'look:m-0 look:text-[13px] look:text-ink-2';
/** A key to a chart: a small square before the words. */
export const LEGEND =
  "look:before:mr-1.5 look:before:inline-block look:before:size-2.5 look:before:rounded-[2px] look:before:align-[-1px] look:before:content-['']";
/** A line of links that wraps; each link with its icon. */
export const ITEM_LINKS =
  'look:flex look:flex-wrap look:gap-x-4 look:gap-y-1 look:text-[13px] look:[&_[data-ui~=link]]:inline-flex look:[&_[data-ui~=link]]:items-center look:[&_[data-ui~=link]]:gap-1';
/** An item's status icon: grey until started or done; its colour eases. */
export const ITEM_ICON =
  'look:text-border-strong look:[transition:color_var(--motion-normal)_var(--motion-easing),transform_var(--motion-normal)_var(--motion-easing)]';
/** A key in a drill: a small square with a letter or digit. */
export const DRILL_KEY =
  'look:inline-grid look:size-6 look:place-items-center look:rounded-[6px] look:border look:border-border look:bg-surface look:text-[12px] look:font-semibold look:text-ink-2';
/** A drill's card: its heading, lines and buttons close together. */
export const DRILL_CARD =
  'look:grid look:max-w-[680px] look:gap-3.5 look:rounded-lg look:border look:border-border look:bg-surface look:px-6 look:py-[22px] look:[box-shadow:var(--shadow-sm)] look:[&_h2]:m-0 look:[&_h2:focus]:[outline:none] look:[&_p]:m-0 look:[&_[data-ui~=button]]:justify-self-start';
/** What will be sent, as a list of label and value. */
export const SENT_FIELDS =
  'look:m-0 look:grid look:gap-2 look:rounded-md look:border look:border-border look:bg-surface-2 look:px-3.5 look:py-3 look:text-[14px] look:leading-[1.45] look:[&>div]:grid look:[&>div]:grid-cols-[96px_minmax(0,1fr)] look:[&>div]:gap-3 look:[&_dt]:font-semibold look:[&_dt]:text-meta look:[&_dd]:m-0 look:[&_dd]:[overflow-wrap:anywhere] look:[&_[data-muted]_dd]:text-meta';
/** Two or three choices as one pill; the chosen one filled teal. */
export const SEGMENTS =
  'look:inline-flex look:rounded-[999px] look:border look:border-border look:bg-surface look:p-[3px] look:[&_label]:relative look:[&_label]:cursor-pointer look:[&_label]:rounded-[999px] look:[&_label]:px-3 look:[&_label]:py-[5px] look:[&_label]:text-[13px] look:[&_label]:font-semibold look:[&_label]:text-meta look:[&_label[data-on]]:bg-primary look:[&_label[data-on]]:text-on-brand look:[&_input]:absolute look:[&_input]:inset-0 look:[&_input]:size-full look:[&_input]:cursor-pointer look:[&_input]:opacity-0 look:[&_label:has(input:focus-visible)]:[outline:2px_solid_var(--primary)] look:[&_label:has(input:focus-visible)]:[outline-offset:2px]';
/** A running clock: bold, its digits even. */
export const LIVE_TIMER =
  'look:font-semibold look:tracking-[0.02em] look:tabular-nums';
/** Time left and a thin bar under it, against the right edge (the left on a phone). */
export const LIVE_COUNTDOWN =
  'look:grid look:min-w-40 look:justify-items-end look:gap-1 look:phone:justify-items-start';
/** A held countdown's bar is grey. */
const LIVE_COUNTDOWN_PAUSED =
  'look:[&_[data-ui~=countdown-bar]>i]:bg-border-strong';
export const LIVE_COUNTDOWN_OF = 'look:text-[13px] look:text-ink-2';
export const LIVE_COUNTDOWN_BAR =
  'look:block look:h-1 look:w-full look:overflow-hidden look:rounded-[2px] look:bg-subtle look:[&>i]:block look:[&>i]:h-full look:[&>i]:bg-primary';
/** A category's icon before its words: the meta grey, on the text line. */
export const CATEGORY_ICON = 'look:mr-[7px] look:align-[-2px] look:text-meta';
export const LIVE_COUNTDOWN_PAUSED_FULL = `${LIVE_COUNTDOWN} ${LIVE_COUNTDOWN_PAUSED}`;
/** A week page's title block: the title large and balanced, its facts under it. */
export const WEEK_HEAD =
  'look:mt-2.5 look:grid look:gap-1 look:[&_h1]:m-0 look:[&_h1]:text-[32px] look:[&_h1]:leading-[1.15] look:[&_h1]:tracking-[-0.01em] look:[&_h1]:[text-wrap:balance] look:phone:[&_h1]:text-[24px]';
export const WEEK_HEAD_FACTS =
  'look:m-0 look:text-[15px] look:text-ink-2 look:[&_b]:text-ink';
/** A week's region: centred on a wide window; its items fade while a filter loads. */
export const WEEK_REGION =
  'look:min-[1600px]:mx-auto look:min-[1600px]:max-w-[1180px] look:[&.is-pending_[data-ui~=week-items]]:opacity-55 look:[&.is-pending_[data-ui~=week-items]]:[transition:opacity_var(--motion-fast)_var(--motion-easing)]';
/** A list's search and filters on one line (full width on a phone; in a roadmap head, compact). */
export const ITEM_FILTERS =
  'look:flex look:flex-wrap look:items-center look:gap-2 look:[&_label]:m-0 look:[&_input]:box-border look:[&_input]:h-10 look:[&_input]:text-[14px] look:[&_select]:box-border look:[&_select]:h-10 look:[&_select]:text-[14px] look:[&_input[type=search]]:w-[220px] look:[&_select]:min-h-10 look:[&_select]:min-w-[150px] look:[&_select]:px-3 look:[&_select]:py-1.5 look:phone:[&_input[type=search]]:w-full look:phone:[&_select]:w-full look:[[data-ui~=roadmap-head]_&_input[type=search]]:w-[200px] look:phone:[[data-ui~=roadmap-head]_&]:order-3 look:phone:[[data-ui~=roadmap-head]_&]:min-w-0 look:phone:[[data-ui~=roadmap-head]_&]:basis-full look:phone:[[data-ui~=roadmap-head]_&]:flex-nowrap look:phone:[[data-ui~=roadmap-head]_&_label:first-child]:min-w-0 look:phone:[[data-ui~=roadmap-head]_&_label:first-child]:flex-1 look:phone:[[data-ui~=roadmap-head]_&_input[type=search]]:w-full look:phone:[[data-ui~=roadmap-head]_&_select]:w-[118px] look:phone:[[data-ui~=roadmap-head]_&_select]:min-w-0';

/*
 * The page's frame (Phase B, the last of app.css): heads, Today's workspace and its rail, the
 * attention rows and the small pieces several pages share.
 */

/** A page's head: the title at the left, its actions at the right; stacked on a phone. Hook: `page-head`. */
export const PAGE_HEAD =
  'look:mb-6 look:flex look:flex-wrap look:items-end look:justify-between look:gap-x-6 look:gap-y-3 look:phone:flex-col look:phone:items-start look:[&_h1]:mb-0';
/** A head with Rumi's pose before the title: the two on one centred line. */
export const PAGE_HEAD_POSE = merge(
  PAGE_HEAD,
  'look:items-center look:phone:items-center',
);
/** Practice's and Jobs' head: on a phone the title and More on one row, the primary under them. Hook: `practice-head`. */
export const PAGE_HEAD_PRACTICE = merge(
  PAGE_HEAD,
  'look:phone:grid look:phone:grid-cols-[minmax(0,1fr)_auto] look:phone:items-center look:phone:gap-x-3 look:phone:gap-y-2.5',
);
/** A problem's or an application's head: closer on a phone. */
export const PAGE_HEAD_PROBLEM = merge(PAGE_HEAD, 'look:phone:gap-2.5');
/** The cluster at a head's right, the primary last. */
export const PAGE_HEAD_ACTIONS =
  'look:flex look:flex-wrap look:items-center look:gap-x-2.5 look:gap-y-2';
/** In Practice's head the cluster's parts join the head's own grid on a phone. */
export const PAGE_HEAD_ACTIONS_PRACTICE = merge(
  PAGE_HEAD_ACTIONS,
  'look:phone:contents',
);

/** A head as Today's: the title row, then a summary. Hook: `today-head` (and `roadmap-head` on a roadmap). */
export const TODAY_HEAD = 'look:mb-[18px]';
/** A roadmap's head: centred as one reading block on a wide window. */
export const ROADMAP_HEAD = merge(
  TODAY_HEAD,
  'look:min-[1600px]:mx-auto look:min-[1600px]:max-w-[1180px]',
);
/** The head's one row: the title, then its actions; it never wraps but on a roadmap's phone. */
export const TODAY_HEAD_ROW =
  'look:relative look:flex look:flex-nowrap look:items-center look:gap-x-5 look:gap-y-3 look:phone:gap-2';
/** The title and what sits beside it (a date, the arrows); the h1 smaller and on one line on a phone. */
export const TODAY_TITLE =
  'look:mr-auto look:flex look:min-w-0 look:flex-[1_1_auto] look:flex-wrap look:items-baseline look:gap-x-3.5 look:gap-y-2 look:phone:flex-nowrap look:phone:items-center look:phone:gap-1.5 look:[&_h1]:m-0 look:[&_h1]:text-[36px] look:[&_h1]:tracking-[-0.02em] look:phone:[&_h1]:text-[24px] look:phone:[&_h1]:whitespace-nowrap';
/** A head's actions at the right; a button in it may wrap its words. */
export const TODAY_HEAD_ACTIONS =
  'look:flex look:flex-wrap look:items-center look:justify-end look:gap-2.5 look:[&>[data-ui~=button]]:max-w-full look:[&>[data-ui~=button]]:text-left look:[&>[data-ui~=button]]:whitespace-normal';
/** A head's facts under the title, a dot between them (one to a line on a phone). Hook: `today-summary`. */
export const TODAY_SUMMARY =
  "look:mx-0 look:mt-2.5 look:mb-0 look:flex look:flex-wrap look:items-center look:gap-2.5 look:text-[16px] look:text-ink-2 look:[&>span+span]:before:content-['_·_'] look:phone:[&>span]:block look:phone:[&>span+span]:before:content-none";

/** A section's heading and its count or action, on the baseline. Hook: `agenda-head`. */
export const AGENDA_HEAD =
  'look:mb-1.5 look:flex look:items-baseline look:justify-between look:gap-3';
export const AGENDA_HEADING =
  'look:m-0 look:text-[28px] look:tracking-[-0.01em]';

/** Today's workspace: the day; Home's goal that is on is tinted by `--row-tint`. */
export const TODAY_WORKSPACE =
  "look:mt-4 look:grid look:grid-cols-[minmax(0,1fr)] look:items-start look:gap-x-8 look:gap-y-0 look:[grid-template-areas:'launcher'_'agenda'] look:[--row-tint:var(--today-row-tint)] look:phone:pb-4";
/** With a rail of 340px beside the day; one column below 1100px, the rail last. */
export const TODAY_WORKSPACE_RAIL = merge(
  TODAY_WORKSPACE,
  "look:grid-cols-[minmax(0,1fr)_340px] look:grid-rows-[auto_1fr] look:[grid-template-areas:'launcher_rail'_'agenda_rail'] look:max-[1100px]:grid-cols-[minmax(0,1fr)] look:max-[1100px]:grid-rows-none look:max-[1100px]:gap-0 look:max-[1100px]:[grid-template-areas:'launcher'_'agenda'_'rail']",
);
/** The rail beside the day; under it below 1100px. */
export const TODAY_RAIL =
  'look:min-w-0 look:[grid-area:rail] look:max-[1100px]:mt-6 look:max-[1100px]:flex look:max-[1100px]:flex-col';
/** The list beside a rail (Jobs, the Weekly review). */
export const RAIL_MAIN = 'look:min-w-0 look:[grid-area:main]';
/** A rail card with Rumi's pose in its corner: its heading and first line keep clear of it. */
export const CORNER_POSE_CARD =
  'look:relative look:min-h-24 look:[&>h2]:pr-[76px] look:[&>p:first-of-type]:pr-[76px]';
/** A row of a rail's list, ruled off from the one above. */
export const RAIL_ITEM =
  'look:border-t look:border-t-divider look:first:[border-top:0]';

/** One attention row: ruled off from the one above; its tile takes the source's tint. */
export const ATTENTION_ROW =
  'look:border-t look:border-t-divider look:px-0 look:py-1 look:first:[border-top:0] look:data-[source=practice]:[--tile-bg:var(--practice-tile-bg)] look:data-[source=practice]:[--tile-fg:var(--practice-tile-fg)] look:data-[source=roadmap]:[--tile-bg:var(--info-bg)] look:data-[source=roadmap]:[--tile-fg:var(--info-text)] look:data-[source=notification]:[--tile-bg:var(--warning-bg)] look:data-[source=notification]:[--tile-fg:var(--warning-text)] look:data-[source=weekly]:[--tile-bg:var(--success-bg)] look:data-[source=weekly]:[--tile-fg:var(--success-text)] look:data-[source=rumi]:[--tile-bg:var(--primary-soft)] look:data-[source=rumi]:[--tile-fg:var(--primary)]';
/** The row's body: the tile, the words, what is at the right; a link's title turns teal under the pointer. */
export const ATTENTION_LINK =
  'look:grid look:grid-cols-[48px_minmax(0,1fr)_auto] look:items-center look:gap-x-[18px] look:gap-y-0 look:rounded-[10px] look:px-0 look:py-3.5 look:text-inherit look:[a&:hover_[data-ui~=attention-title]]:text-primary look:[button&]:w-full look:[button&]:cursor-pointer look:[button&]:[background:none] look:[button&]:[border:0] look:[button&]:px-0 look:[button&]:py-4 look:[button&]:text-left look:[button&]:text-inherit';
/** The source's tile: 48px, its icon in the source's colour. */
export const ATTENTION_ICON =
  'look:inline-flex look:size-12 look:items-center look:justify-center look:rounded-[12px] look:[background:var(--tile-bg,var(--tint))] look:[color:var(--tile-fg,var(--primary))]';
export const ATTENTION_MAIN = 'look:grid look:min-w-0 look:gap-px';
/** The small label over a row's title: spaced capitals in the meta grey. */
export const ATTENTION_LABEL =
  'look:text-[13px] look:font-semibold look:tracking-[0.08em] look:text-meta look:uppercase';
/** A row's title. Hook: `attention-title`. */
export const ATTENTION_TITLE =
  'look:text-[18px] look:font-semibold look:text-ink look:[overflow-wrap:anywhere] look:motion-safe:[transition:background-color_160ms_var(--motion-easing),color_160ms_var(--motion-easing),border-color_160ms_var(--motion-easing)]';
export const ATTENTION_CONTEXT = 'look:text-[16px] look:text-ink-2';
export const ATTENTION_CHEVRON = 'look:text-meta';
/** An empty list's line. */
export const ATTENTION_EMPTY =
  'look:mx-0 look:my-2 look:text-[14px] look:text-ink-2';
/** The same line in a rail card, closer to its heading. */
export const RAIL_EMPTY =
  'look:mx-0 look:mt-1 look:mb-0 look:text-[14px] look:text-ink-2';

/** Chips that fill a form (a template, a kind, a length). Hook: `template-chips`. */
export const TEMPLATE_CHIPS = 'look:mb-3.5 look:flex look:flex-wrap look:gap-2';
/** One chip; teal while pressed. */
export const TEMPLATE_CHIP =
  'look:min-h-8 look:cursor-pointer look:rounded-pill look:border look:border-border look:bg-surface look:px-3 look:py-1 look:text-[13px] look:font-medium look:text-ink look:hover:border-primary look:hover:text-primary look:aria-pressed:border-primary look:aria-pressed:bg-primary-soft look:aria-pressed:font-semibold look:aria-pressed:text-primary';
