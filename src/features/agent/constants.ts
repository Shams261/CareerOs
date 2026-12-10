/** Rumi's name on screen. Kept apart from `domain.ts` so client code never bundles its schemas. */
export { AGENT_NAME } from '@/lib/rumi';
/** The longest message the owner can send. */
export const MESSAGE_MAX = 2000;
/** WI-162 (audit A): under an answer that did not finish, and the message its button sends. */
export const CUT_SHORT = 'Cut short.';
/** WI-162 (audit U): under an answer the owner stopped. */
export const STOPPED = 'Stopped.';
/** WI-162: shown in place of an answer that twice said a card was ready when none was made. */
export const NO_CARD_LINE =
  'No card was made. Say again what you want on it, and I will make one.';
export const CONTINUE_TEXT = 'Continue from where you stopped.';
/** WI-162: a model call that returned no text and no tool call. */
export const RAN_OUT = 'The answer ran out before it began. Try again.';
/** WI-162 (audit B): the receipt's one word after an Undo, and while it runs. */
export const UNDONE = 'Undone';
export const UNDOING = 'Undoing…';
/** WI-162 (audit L): the same question is still being answered; a question that never arrived. */
export const STILL_ANSWERING = 'Still answering…';
export const NOT_SENT = 'Not sent: no connection. Try again.';
