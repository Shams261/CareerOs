'use server';
import { runAction } from '@/server/action';
import { owner } from '@/server/db';
import { syncSoon } from '@/features/calendar/background';
import type { ActionState } from '@/lib/action-state';
import { PreviewRequired } from '@/features/schedule/editing';
import {
  addJobNote,
  addInterviewToSchedule,
  addPrepItem,
  answerRound,
  changeStage,
  completeFollowUp,
  createApplication,
  recordRoundResult,
  rescheduleRound,
  saveJobReminders,
  scheduleRound,
  setFollowUp,
  setPrepItemDone,
  stageUndo,
  updateDetails,
  updateRoundDetails,
} from './service';
const perform = (work: () => Promise<unknown>, message: string) =>
  runAction(
    async () => {
      const result = await work();
      const extra =
        result && typeof result === 'object'
          ? (result as {
              undo?: ActionState['undo'];
              link?: ActionState['link'];
            })
          : {};
      return {
        message,
        ...(extra.undo ? { undo: extra.undo } : {}),
        ...(extra.link ? { link: extra.link } : {}),
      };
    },
    {
      area: 'jobs',
      known: (error) =>
        error instanceof PreviewRequired
          ? {
              message: 'Possible duplicate application.',
              token: error.token,
              preview: error.lines,
            }
          : undefined,
      after: async () => syncSoon(await owner()),
    },
  );
const fields = (f: FormData) => Object.fromEntries(f);
export async function createApplicationAction(_s: ActionState, f: FormData) {
  return perform(async () => {
    const app = await createApplication(await owner(), fields(f));
    return { link: { href: `/jobs/${app.id}`, label: 'Open application' } };
  }, 'Application added.');
}
export async function detailsAction(_s: ActionState, f: FormData) {
  return perform(
    async () => updateDetails(await owner(), fields(f)),
    'Details saved.',
  );
}
export async function stageAction(_s: ActionState, f: FormData) {
  return perform(async () => {
    const activity = await changeStage(await owner(), fields(f));
    // Undo moves the application back; history stays append-only (one more entry). A close
    // comes back whole: its interviews, blocks, next action and reminders (WI-160).
    return activity.fromStage
      ? {
          undo: stageUndo(activity.applicationId, activity.fromStage, activity),
        }
      : {};
  }, 'Stage updated. History recorded.');
}
export async function followUpAction(_s: ActionState, f: FormData) {
  return perform(
    async () => setFollowUp(await owner(), fields(f)),
    'Next step saved.',
  );
}
/** Done on a next step; its Undo brings the step back as it was (WI-167, T2-11). */
export async function followUpDoneAction(_s: ActionState, f: FormData) {
  return perform(
    async () => completeFollowUp(await owner(), fields(f)),
    'Done.',
  );
}
export async function roundAction(_s: ActionState, f: FormData) {
  const onCalendar = f.get('addToSchedule') === 'on';
  return perform(
    async () => {
      const user = await owner();
      const round = await scheduleRound(user, fields(f));
      if (onCalendar) await addInterviewToSchedule(user, round.id);
    },
    onCalendar
      ? 'Interview added, with a goal on its day.'
      : 'Interview added.',
  );
}
export async function roundDetailsAction(_s: ActionState, f: FormData) {
  return perform(
    async () => updateRoundDetails(await owner(), fields(f)),
    'Interview details saved.',
  );
}
export async function rescheduleAction(_s: ActionState, f: FormData) {
  return perform(
    async () => rescheduleRound(await owner(), fields(f)),
    'Interview rescheduled. Previous time kept in the timeline.',
  );
}
export async function resultAction(_s: ActionState, f: FormData) {
  return perform(
    async () => recordRoundResult(await owner(), fields(f)),
    'Saved.',
  );
}
/**
 * How did it go? (WI-161): one press is the result, the stage and the next step; Undo takes
 * all three back.
 */
export async function answerAction(_s: ActionState, f: FormData) {
  return perform(async () => {
    const undo = await answerRound(await owner(), fields(f));
    return undo ? { undo: { kind: 'restore-answer', payload: undo } } : {};
  }, 'Result saved.');
}
export async function prepAction(_s: ActionState, f: FormData) {
  return perform(
    async () => addPrepItem(await owner(), fields(f)),
    'Prep item added.',
  );
}
export async function prepDoneAction(_s: ActionState, f: FormData) {
  return perform(
    async () =>
      setPrepItemDone(
        await owner(),
        String(f.get('id') ?? ''),
        f.get('completed') === 'true',
      ),
    'Prep item updated.',
  );
}
export async function jobNoteAction(_s: ActionState, f: FormData) {
  return perform(
    async () => addJobNote(await owner(), fields(f)),
    'Note added to timeline.',
  );
}
/** Settings → Reminders: the two times, saved without touching either switch (WI-165). */
export async function jobReminderAction(_s: ActionState, f: FormData) {
  return perform(
    async () =>
      saveJobReminders(await owner(), {
        followUpTime: String(f.get('followUpTime') ?? ''),
        interviewOffset: String(f.get('interviewOffset') ?? ''),
      }),
    'Job reminder times saved.',
  );
}
/** Settings → Reminders: one job reminder on or off, by its row's switch (WI-165). */
export async function jobReminderSwitchAction(_s: ActionState, f: FormData) {
  const on = f.get('on') === '1';
  const interview = f.get('which') === 'interview';
  return perform(
    async () =>
      saveJobReminders(
        await owner(),
        interview ? { interviewEnabled: on } : { followUpEnabled: on },
      ),
    `${interview ? 'Interview' : 'Job follow-up'} reminder is ${on ? 'on' : 'off'}.`,
  );
}
export async function scheduleInterviewAction(_s: ActionState, f: FormData) {
  return perform(
    async () =>
      addInterviewToSchedule(await owner(), String(f.get('id') ?? '')),
    'Interview added as a goal on its day.',
  );
}
