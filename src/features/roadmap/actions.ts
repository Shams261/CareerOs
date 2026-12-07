'use server';
import { runAction } from '@/server/action';
import { owner } from '@/server/db';
import type { ActionState } from '@/lib/action-state';
import { dayKey } from '@/lib/time';
import { doneMessage } from './domain';
import { itemStatePayload, removedItemPayload } from './undo';
import {
  addItems,
  applyItemOp,
  saveGoal,
  saveItem,
  saveItemAskedNote,
  saveItemNotes,
  saveRoadmap,
} from './service';

type Done = string | { message: string; undo?: ActionState['undo'] };
const perform = (work: () => Promise<Done>) =>
  runAction(work, { area: 'roadmap' });
export async function goalAction(_s: ActionState, f: FormData) {
  return perform(async () => {
    await saveGoal(await owner(), Object.fromEntries(f));
    return f.get('id') ? 'Target saved.' : 'Target added.';
  });
}
export async function roadmapAction(_s: ActionState, f: FormData) {
  return perform(async () => {
    await saveRoadmap(await owner(), {
      ...Object.fromEntries(f),
      archived: f.get('archived') === 'on',
      // The switch is on the edit form only; a new roadmap starts with Study AI off.
      studyAi: f.get('id') ? f.get('studyAi') === 'on' : undefined,
    });
    return f.get('id') ? 'Roadmap saved.' : 'Roadmap added.';
  });
}
export async function bulkItemsAction(_s: ActionState, f: FormData) {
  return perform(async () => {
    const n = await addItems(await owner(), Object.fromEntries(f));
    return `${n} item${n === 1 ? '' : 's'} added.`;
  });
}
export async function itemAction(_s: ActionState, f: FormData) {
  return perform(async () => {
    await saveItem(await owner(), Object.fromEntries(f));
    return 'Item saved.';
  });
}
export async function noteAction(_s: ActionState, f: FormData) {
  return perform(async () => {
    await saveItemNotes(await owner(), {
      id: f.get('id'),
      notes: f.get('notes') ?? '',
    });
    return 'Note saved.';
  });
}
export async function askedNoteAction(_s: ActionState, f: FormData) {
  return perform(async () => {
    await saveItemAskedNote(await owner(), {
      id: f.get('id'),
      askedNote: f.get('askedNote') ?? '',
    });
    return 'Saved.';
  });
}
export async function itemOpAction(_s: ActionState, f: FormData) {
  return perform(async () => {
    const user = await owner();
    const done = await applyItemOp(user, { id: f.get('id'), op: f.get('op') });
    const { op, item } = done;
    if (op === 'remove' && 'removed' in done)
      return {
        message: 'Removed.',
        // The whole row and what pointed at it (WI-158, ARCH-4): Undo brings the item back
        // with its id, role, dates, links and kept cards.
        undo: {
          kind: 'restore-roadmap-item',
          payload: removedItemPayload(item, done.removed),
        },
      };
    // Every change of state can be taken back (WI-089: Done and Revised too, since their
    // answer now floats away from the row): the item's previous marks and schedule come back.
    if (
      op === 'reopen' ||
      op === 'unstart' ||
      op === 'done' ||
      op === 'revised'
    )
      return {
        message:
          op === 'unstart'
            ? 'Back to not started.'
            : op === 'done'
              ? doneMessage(item, dayKey(new Date(), user.timezone))
              : op === 'revised'
                ? 'Revision recorded; the next one is scheduled.'
                : item.nextRevisionAt
                  ? 'Reopened; the revision schedule is cleared.'
                  : 'Reopened.',
        undo: {
          kind: 'restore-roadmap-state',
          payload: {
            ...itemStatePayload(item),
            // The week's goals this Done finished open again with its Undo (ARCH-12).
            weekGoalIds: 'fulfilled' in done ? done.fulfilled : [],
          },
        },
      };
    return op === 'asked'
      ? 'Marked as asked in an interview.'
      : op === 'unasked'
        ? 'Interview mark removed.'
        : op === 'start'
          ? 'Started.'
          : 'Saved.';
  });
}
