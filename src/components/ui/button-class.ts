import { ui } from './classes';
import type { ClassValue } from 'clsx';

/*
 * The app's buttons and text links as Tailwind classes (no React, no Zod), for server and client
 * code alike. Each look also carries its old class names as a `data-ui` hook, so a rule for a
 * button inside a place (`[&_[data-ui~=button]]:…`) still finds it at the same specificity.
 * A look's classes carry the `look:` variant (globals.css), so a caller's own utilities win over
 * them in every state, as they did over the old classes.
 * A rule for an icon inside is written `[:where(&_svg)]:`: it weighs nothing, so a class on the
 * icon itself still wins.
 */

export type ButtonLook = {
  /** `link` is a text button: teal, underlined, no box. */
  variant?: 'primary' | 'secondary' | 'destructive' | 'link';
  size?: 'small';
  /** The destructive word in a menu or a row: red text on a secondary or link button. */
  tone?: 'danger';
  /** More names for the `data-ui` hook, for a place that styles this button (`today-util`). */
  hook?: string;
};

/**
 * Every boxed button: one 44px line, centred, 13px semibold, a 12px corner; an icon 6px from its
 * word (WI-168, the final audit's UX-7: the primary Done had its tick against the word).
 */
const SHAPE =
  'look:inline-flex look:min-h-11 look:items-center look:justify-center look:rounded-md look:border-2 look:px-4 look:py-[10px] look:text-[13px] look:font-semibold look:has-[svg]:gap-1.5';
/** Colour changes ease in; a press shrinks it a little (never while disabled). */
const MOTION =
  'look:motion-safe:[transition:background-color_var(--motion-fast)_var(--motion-easing),border-color_var(--motion-fast)_var(--motion-easing),box-shadow_var(--motion-fast)_var(--motion-easing),transform_var(--motion-fast)_var(--motion-easing)] look:motion-safe:not-disabled:active:[transform:translate(0,0)_scale(0.98)]';
/**
 * WI-170 (ADR-045), the trail poster: a boxed button lifts onto its offset shadow under the
 * pointer and settles back when pressed.
 */
const LIFT =
  'look:not-disabled:hover:[box-shadow:var(--shadow-poster-sm)] look:motion-safe:not-disabled:hover:[transform:translate(-1px,-1px)] look:not-disabled:active:[box-shadow:none]';
/** Disabled is faded; while its form is sending, the label gives way to a spinner. */
const STATES =
  "look:disabled:cursor-not-allowed look:disabled:opacity-65 look:aria-busy:pointer-events-none look:aria-busy:relative look:aria-busy:cursor-wait look:aria-busy:text-transparent look:aria-busy:after:absolute look:aria-busy:after:size-4 look:aria-busy:after:animate-[silsila-spin_700ms_linear_infinite] look:aria-busy:after:rounded-[50%] look:aria-busy:after:border-2 look:aria-busy:after:border-solid look:aria-busy:after:content-[''] look:motion-reduce:aria-busy:after:animate-none";
/** The spinner's ring, open on the right; after the colours, which would otherwise replace it. */
const SPINNER_GAP = 'look:aria-busy:after:border-r-transparent';
const PRIMARY =
  'look:border-outline look:bg-primary look:text-on-brand look:hover:bg-primary-hover look:active:bg-primary-active look:aria-busy:after:border-on-brand';
const SECONDARY =
  'look:border-border-strong look:bg-surface look:hover:border-outline look:text-ink look:hover:bg-gold-soft look:aria-busy:after:border-ink';
/** A destructive button keeps its colours under the pointer and when pressed. */
const DESTRUCTIVE =
  'look:border-danger look:bg-danger-soft look:text-danger look:aria-busy:after:border-ink';
/** The small size: 36px high (44px for a finger), an icon a little apart from its word. */
const SMALL =
  'look:min-h-9 look:px-3 look:py-1.5 look:pointer-coarse:min-h-11 look:has-[svg]:gap-0 look:[&_svg]:mr-1';
/** An icon in a line of text sits on the line. */
const INLINE_ICON = 'look:[&_svg]:inline-block look:[&_svg]:align-[-0.15em]';
/** A text button: teal, underlined, no box; 32px high (44px for a finger). */
const LINK_BUTTON = `look:min-h-8 look:cursor-pointer look:border-0 look:bg-transparent look:p-0 look:text-[13px] look:font-semibold look:text-primary look:underline look:underline-offset-4 look:pointer-coarse:min-h-11 ${INLINE_ICON}`;
/** A text link: teal, underlined, 13px semibold. */
const LINK = `look:text-[13px] look:font-semibold look:text-primary look:underline look:underline-offset-4 ${INLINE_ICON}`;

/** The look's old class names, kept as the `data-ui` hook. */
export function buttonHook({
  variant = 'primary',
  size,
  tone,
  hook,
}: ButtonLook) {
  return [
    variant === 'link' ? 'link-button' : 'button',
    variant === 'secondary' || variant === 'destructive' ? variant : '',
    variant === 'link' ? '' : size,
    tone,
    hook,
  ]
    .filter(Boolean)
    .join(' ');
}

/** The classes of a look, then the caller's own. */
export function buttonClass(look: ButtonLook, ...extra: ClassValue[]) {
  return ui(lookClass(look), ...extra);
}

function lookClass({ variant = 'primary', size, tone }: ButtonLook) {
  if (variant === 'link')
    return ui(LINK_BUTTON, tone === 'danger' && 'look:text-danger');
  return ui(
    SHAPE,
    MOTION,
    LIFT,
    STATES,
    variant === 'secondary'
      ? SECONDARY
      : variant === 'destructive'
        ? DESTRUCTIVE
        : PRIMARY,
    SPINNER_GAP,
    size === 'small' && SMALL,
    // Red text on a secondary button, even while it sends.
    tone === 'danger' &&
      variant === 'secondary' &&
      'look:text-danger look:aria-busy:text-danger',
  );
}

/** The class and the hook, for an element styled as a button: `<a {...buttonProps(look)}>`. */
export function buttonProps(look: ButtonLook, ...extra: ClassValue[]) {
  return {
    className: buttonClass(look, ...extra),
    'data-ui': buttonHook(look),
  };
}

/** The class and the hook of a text link. */
export function linkProps(...extra: ClassValue[]) {
  return { className: ui(LINK, ...extra), 'data-ui': 'link' };
}
