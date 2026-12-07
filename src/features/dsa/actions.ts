'use server';
import { runAction } from '@/server/action';
import { owner } from '@/server/db';
import type { ActionState } from '@/lib/action-state';
import {
  saveProblem,
  saveProblemNotes,
  saveTopic,
  setCurrentTopic,
  setPatternComplete,
  setRevisionStep,
} from './service';
import { patternLabel } from './manifest';
const perform = (work: () => Promise<string>) =>
  runAction(work, {
    area: 'dsa',
    fallback:
      'Unable to save. Check for a duplicate topic name, then reload and try again.',
  });
export async function topicAction(_state: ActionState, form: FormData) {
  return perform(async () => {
    await saveTopic(await owner(), {
      ...Object.fromEntries(form),
      current: form.get('current') === 'on',
    });
    return 'Topic saved.';
  });
}
export async function problemAction(_state: ActionState, form: FormData) {
  return perform(async () => {
    await saveProblem(await owner(), Object.fromEntries(form));
    return 'Problem saved.';
  });
}
/** Start on a pattern (WI-155): it becomes the current study; no timer starts. */
export async function makeCurrentAction(_state: ActionState, form: FormData) {
  return perform(async () => {
    const topic = await setCurrentTopic(
      await owner(),
      String(form.get('id') ?? ''),
    );
    return `Studying ${patternLabel(topic.name)} now.`;
  });
}
/** Mark complete, or Not done again (WI-155): the owner's mark on the pattern only. */
export async function patternCompleteAction(
  _state: ActionState,
  form: FormData,
) {
  return perform(async () => {
    const complete = form.get('complete') === 'true';
    const topic = await setPatternComplete(
      await owner(),
      String(form.get('id') ?? ''),
      complete,
    );
    const name = patternLabel(topic.name);
    return complete ? `${name} marked complete.` : `${name} is open again.`;
  });
}
/** A revision step's status, set by the owner's select (ADR-038, WI-155). */
export async function revisionStepAction(_state: ActionState, form: FormData) {
  return perform(async () => {
    const step = Number(form.get('step'));
    const done = form.get('status') === 'done';
    await setRevisionStep(
      await owner(),
      String(form.get('id') ?? ''),
      step,
      done,
    );
    return `Revision ${step} ${done ? 'completed' : 'not completed'}.`;
  });
}
/** "What I learned" (WI-155). */
export async function problemNotesAction(_state: ActionState, form: FormData) {
  return perform(async () => {
    await saveProblemNotes(
      await owner(),
      String(form.get('id') ?? ''),
      String(form.get('notes') ?? ''),
    );
    return 'Saved.';
  });
}
