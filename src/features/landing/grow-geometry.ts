/**
 * The landing hero's picture, measured once (WI-175): "Silsila" in the app's own display face
 * (Cormorant Garamond 600, `src/assets/fonts/cormorant-garamond-600.woff2`) at 220 on a 1200 by
 * 400 picture, centred on 600, its baseline at 292, and the vine that runs along its foot. The
 * numbers come from that font file in a browser (getStartPositionOfChar, the ink of each i's
 * dot, getPointAtLength along the vine), so the server draws the finished picture with no
 * measuring at all, and the animation only moves what is already there. Pure data.
 */
export const GROW_VIEW = { w: 1200, h: 400 } as const;
export const GROW_BASE = 292;
export const GROW_SIZE = 220;
/** The word leans like the header's lettering did (WI-173): skewed about its baseline. */
export const GROW_LEAN = -10;

export const GROW_VINE =
  'M150 306 C220 282 282 322 344 300 S468 294 540 300 S660 306 740 298 S862 292 924 302 S1010 320 1050 298';
export const GROW_VINE_LENGTH = 908.2;
export const GROW_SEED = { x: 150, y: 302 } as const;
export const GROW_TIP = { x: 1050, y: 298 } as const;

export type GrowLetter = {
  char: string;
  /** Where the letter starts on the baseline (before the lean). */
  x: number;
  /** Its middle, where the can pours. */
  mid: number;
  /** How far along the vine it stands: the vine reaches it there. */
  at: number;
  /** The vine's height under it. */
  foot: number;
};

export const GROW_LETTERS: GrowLetter[] = [
  { char: 'S', x: 344.1, mid: 399.9, at: 253.2, foot: 289.2 },
  { char: 'i', x: 455.7, mid: 485, at: 338.5, foot: 294 },
  { char: 'l', x: 514.2, mid: 543.4, at: 397.3, foot: 300.3 },
  { char: 's', x: 572.5, mid: 609.6, at: 463.6, foot: 304 },
  { char: 'i', x: 646.6, mid: 675.9, at: 529.9, foot: 303.1 },
  { char: 'l', x: 705.1, mid: 734.3, at: 588.5, foot: 298.6 },
  { char: 'a', x: 763.4, mid: 809.6, at: 664, foot: 293.3 },
];

/** Each i's dot (centre and radius, before the lean): a bud there, fruit at the end. */
export const GROW_DOTS = [
  { letter: 1, cx: 484.5, cy: 170, r: 11.5 },
  { letter: 4, cx: 675.5, cy: 170, r: 11.5 },
] as const;

/** Seven leaves along the vine, one for each day, alternately up and down. */
export const GROW_LEAVES = [
  { at: 69.4, x: 218.5, y: 298.7, rotate: -37.6 },
  { at: 195.5, x: 343.5, y: 300.2, rotate: 22.7 },
  { at: 321.7, x: 468.2, y: 292.1, rotate: -35.8 },
  { at: 447.8, x: 593.8, y: 303.5, rotate: 44.3 },
  { at: 573.9, x: 719.8, y: 299.9, rotate: -47.1 },
  { at: 700.1, x: 845.6, y: 293.5, rotate: 44.4 },
  { at: 826.2, x: 970.6, y: 309.7, rotate: -34 },
] as const;
