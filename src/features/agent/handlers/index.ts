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
};

import type { WriteTool } from '@/features/agent/text';
import type { WriteHandler } from './write';
import { addBlock } from './add-block';
import { addNote } from './add-note';
import { restToday } from './rest-today';

/** The handlers of Rumi's changes made at once, one per write tool (WI-162). */
export const WRITES: Record<WriteTool, WriteHandler<unknown>> = {
  add_note: addNote,
  add_block: addBlock,
  rest_today: restToday,
};
