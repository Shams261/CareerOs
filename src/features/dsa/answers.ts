/**
 * Practice's "How did it go?" (WI-149): three answers, one press is the attempt. Client-safe;
 * shared by the problem page and Rumi's attempt card (WI-162), so both say the same words.
 */
export const HOW_IT_WENT = [
  ['YES', 'On my own'],
  ['PARTIAL', 'With hints'],
  ['NO', 'Needed the solution'],
] as const;
