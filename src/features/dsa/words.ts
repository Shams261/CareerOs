/**
 * Confidence in plain words (WI-063): the stored values stay RED, YELLOW and GREEN; the screen
 * says how sure the owner is, so nobody has to learn a colour code. No imports, so client
 * components can use it without the domain's validation code.
 */
export const CONFIDENCE_WORD = {
  RED: 'Shaky',
  YELLOW: 'Okay',
  GREEN: 'Solid',
} as const;
export type ConfidenceValue = keyof typeof CONFIDENCE_WORD;
export const confidenceWord = (c: ConfidenceValue) => CONFIDENCE_WORD[c];

/** Find a problem's one filter (WI-155): solved or not, or a revision due. */
export const STATUS_FILTERS = {
  '': 'Any status',
  unattempted: 'Not solved',
  solved: 'Solved',
  due: 'Revision due',
} as const;
export type StatusFilter = keyof typeof STATUS_FILTERS;
