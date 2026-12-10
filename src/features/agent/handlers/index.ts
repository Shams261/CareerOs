import 'server-only';
/**
 * The handlers of Rumi's cards (WI-162), one per kind. The map is typed by every card kind the
 * registry declares, so a card without a handler does not compile and no kind can fall through
 * to another's code.
 */
import type { RequestKind } from '../request-domain';
import type { CardHandler } from './card';
import { addApplication } from './add-application';
import { addRound } from './add-round';
import { changeStage } from './change-stage';
import { deleteBlock } from './delete-block';
import { logAttempt } from './log-attempt';
import { markItem } from './mark-item';
import { moveBlock } from './move-block';
import { setGoal } from './set-goal';
import { writeReview } from './write-review';
import { addGoals } from './add-goals';
import { addUnits } from './add-units';
import { askFirst, offerStart } from './held';
import { addRoutine } from './add-routine';

export const CARDS: Record<RequestKind, CardHandler> = {
  move_block: moveBlock,
  delete_block: deleteBlock,
  change_stage: changeStage,
  log_attempt: logAttempt,
  write_review: writeReview,
  mark_item: markItem,
  add_application: addApplication,
  add_round: addRound,
  set_goal: setGoal,
  add_goals: addGoals,
  add_units: addUnits,
  offer_start: offerStart,
  add_routine: addRoutine,
  ask_first: askFirst,
};

export { WRITES } from './write-map';
