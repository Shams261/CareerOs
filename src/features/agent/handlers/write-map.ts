import 'server-only';
/** The handlers of Rumi's changes made at once, one per write tool (WI-162). */
import type { WriteTool } from '@/features/agent/text';
import type { WriteHandler } from './write';
import { addGoal } from './add-goal';
import { addNote } from './add-note';
import { finishGoal } from './finish-goal';
import { logWork } from './log-work';
import { moveGoal } from './move-goal';
import { remember } from './remember';
import { cancelReminder, setReminder } from './reminder';
import { restToday } from './rest-today';
import { startGoal } from './start-goal';
import { writeApplication } from './write-application';

export const WRITES: Record<WriteTool, WriteHandler<unknown>> = {
  add_note: addNote,
  rest_today: restToday,
  add_goal: addGoal,
  start_goal: startGoal,
  finish_goal: finishGoal,
  log_work: logWork,
  move_goal: moveGoal,
  add_application: writeApplication,
  remember,
  set_reminder: setReminder,
  cancel_reminder: cancelReminder,
};
