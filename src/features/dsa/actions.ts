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
import { PHASE_LABEL, PHASES, patternLabel, type Phase } from './manifest';
/** The phase a pattern's row names (WI-168), or none (a workspace without phases). */
const phaseIn = (form: FormData): Phase | null => {
  const raw = form.get('phase');
  return (PHASES as readonly unknown[]).includes(raw) ? (raw as Phase) : null;
};
/** " in Variations", or nothing without a phase. */
const inWords = (phase: Phase | null) =>
  phase ? ` in ${PHASE_LABEL[phase]}` : '';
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
/**
 * Start on a pattern (WI-155): it becomes the current study; no timer starts. Since WI-168 the
 * pattern in the phase of the row pressed.
 */
export async function makeCurrentAction(_state: ActionState, form: FormData) {
  return perform(async () => {
    const phase = phaseIn(form);
    const topic = await setCurrentTopic(
      await owner(),
      String(form.get('id') ?? ''),
      phase,
    );
    return `Studying ${patternLabel(topic.name)}${inWords(phase)} now.`;
  });
}
/**
 * Mark done, or Not done again (WI-155): the owner's mark on the pattern only, in the phase of
 * the row pressed (WI-168).
 */
export async function patternCompleteAction(
  _state: ActionState,
  form: FormData,
) {
  return perform(async () => {
    const complete = form.get('complete') === 'true';
    const phase = phaseIn(form);
    const topic = await setPatternComplete(
      await owner(),
      String(form.get('id') ?? ''),
      complete,
      phase,
    );
    const name = `${patternLabel(topic.name)}${inWords(phase)}`;
    return complete ? `${name} marked done.` : `${name} is open again.`;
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
