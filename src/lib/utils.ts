import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

/**
 * The type scale's sizes (WI-168, `@theme` in globals.css): named for Tailwind Merge, which
 * would otherwise read `text-row` as a colour and drop it beside `text-meta`.
 */
export const TEXT_SIZES = [
  'statement',
  'card-title',
  'section',
  'row',
  'row-2',
  'label',
  'body',
  'small',
  'pill',
];

const twMerge = extendTailwindMerge({
  extend: { theme: { text: TEXT_SIZES } },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
