'use server';
import { redirect } from 'next/navigation';
import { runAction } from '@/server/action';
import { owner } from '@/server/db';
import type { ActionState } from '@/lib/action-state';
import { doneMessage } from './domain';
import { itemStatePayload, removedItemPayload } from './undo';
import {
  addItems,
  applyItemOp,
  saveGoal,
  saveItem,
  saveItemAskedNote,
  saveItemNotes,
  saveHorizonGoal,
  saveRoadmap,
  setItemRevisionStep,
  setPartComplete,
  setRoadmapRevision,
  startPart,
} from './service';
import { partName } from './week-items-domain';

type Done = string | { message: string; undo?: ActionState['undo'] };
const perform = (work: () => Promise<Done>) =>
  runAction(work, { area: 'roadmap' });
export async function goalAction(_s: ActionState, f: FormData) {
  return perform(async () => {
    // From Home and Goal a goal is long-term or short-term (WI-178); elsewhere it is a Target.
    const horizon = f.get('horizon');
    if (horizon === 'long' || horizon === 'short') {
      await saveHorizonGoal(await owner(), Object.fromEntries(f), horizon);
      const name = horizon === 'short' ? 'Short-term goal' : 'Long-term goal';
      return f.get('id') ? `${name} saved.` : `${name} set.`;
    }
    await saveGoal(await owner(), Object.fromEntries(f));
    return f.get('id') ? 'Target saved.' : 'Target added.';
  });
}
export async function roadmapAction(_s: ActionState, f: FormData) {
  let made = '';
  const saved = await perform(async () => {
    const roadmap = await saveRoadmap(await owner(), {
      ...Object.fromEntries(f),
      archived: f.get('archived') === 'on',
      // The switch is on the edit form only; a new roadmap starts with Study AI off.
      studyAi: f.get('id') ? f.get('studyAi') === 'on' : undefined,
      // "Revise items after Done" is on both forms (WI-159, ADR-040).
      revisionOn: f.get('revisionOn') === 'on',
    });
    if (!f.get('id')) made = roadmap.id;
    return f.get('id') ? 'Roadmap saved.' : 'Roadmap added.';
  });
  // A new roadmap opens as its own page with Add items open (WI-159, Y). The redirect stays
  // outside `perform`, which would catch it.
  if (!saved.ok || !made) return saved;
  redirect(`/roadmap/${made}#add-items`);
}
/** The roadmap's ⋯: "Revise items after Done" on or off (WI-159, ADR-040). */
export async function roadmapRevisionAction(_s: ActionState, f: FormData) {
  return perform(async () => {
    const on = f.get('on') === 'true';
    const r = await setRoadmapRevision(await owner(), { id: f.get('id'), on });
    if (!on) return 'Revision is off for this roadmap.';
    return r.started
      ? `Revision is on. ${r.started} done item${r.started === 1 ? '' : 's'} got revision dates.`
      : 'Revision is on: Done starts revision dates.';
  });
}
/** One revision step set Completed or Not completed (WI-159): the owner's select. */
export async function itemRevisionStepAction(_s: ActionState, f: FormData) {
  return perform(async () => {
    const r = await setItemRevisionStep(await owner(), Object.fromEntries(f));
    return r.done
      ? `Revision ${r.step} completed.`
      : `Revision ${r.step} not completed.`;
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
              ? doneMessage('ladderFrom' in done ? done.ladderFrom : null)
              : op === 'revised'
                ? 'step' in done && done.step
                  ? `Revision ${done.step} completed.`
                  : 'Nothing is due for revision on this item today.'
                : item.revisionStartedOn || item.nextRevisionAt
                  ? 'Not done; its revision dates are cleared.'
                  : 'Not done.',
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

/** Start on a part (WI-184): it becomes Roadmap's current study; no timer starts. */
export async function startPartAction(_s: ActionState, f: FormData) {
  return perform(async () => {
    const part = await startPart(await owner(), {
      id: f.get('id'),
      part: f.get('part'),
    });
    return `Studying ${partName(part)} now.`;
  });
}
/** Mark a part done, or Not done again (WI-184): the owner's mark on the part only. */
export async function partCompleteAction(_s: ActionState, f: FormData) {
  return perform(async () => {
    const complete = f.get('complete') === 'true';
    const part = await setPartComplete(await owner(), {
      id: f.get('id'),
      part: f.get('part'),
      complete,
    });
    return complete
      ? `${partName(part)} marked done.`
      : `${partName(part)} is not done.`;
  });
}
