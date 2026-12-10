import 'server-only';
/** The stage card (WI-103): one application's stage. */
import { randomUUID } from 'node:crypto';
import { db } from '@/server/db';
import { isTestNamed } from '@/lib/test-data';
import { changeStageIn, stageUndo } from '@/features/jobs/service';
import { label as stageLabel } from '@/features/jobs/domain';
import { REQUEST_UNDO, requestArgs } from '../request-domain';
import { changed, refused, type CardHandler } from './card';

export const changeStage: CardHandler = {
  async prepare({ user, card }, raw) {
    const a = raw as { applicationId: string; stage: string };
    const app = await db().jobApplication.findFirst({
      where: { id: a.applicationId, userId: user.id },
      select: { company: true, role: true, stage: true },
    });
    if (!app || isTestNamed(app.company, app.role))
      return refused('That application is not in Jobs.');
    if (app.stage === a.stage)
      return refused(`It is already at ${stageLabel(a.stage)}.`);
    return card(
      [
        `${app.company} · ${app.role}`,
        `From ${stageLabel(app.stage)} to ${stageLabel(a.stage)}`,
      ],
      // A fresh request id per press, so the change runs once yet a reopened card can run again.
      { stage: app.stage, requestId: randomUUID() },
    );
  },
  async apply({ tx, user, now }, c) {
    const a = requestArgs.change_stage.parse(c.args);
    const app = await tx.jobApplication.findFirst({
      where: { id: a.applicationId, userId: user.id },
      select: { id: true, stage: true },
    });
    if (!app || app.stage !== c.snapshot.stage) throw new Error(changed);
    // The card's id is the request id, so the stage changes once however often it is sent.
    const moved = await changeStageIn(
      tx,
      user,
      { id: app.id, stage: a.stage, requestId: c.snapshot.requestId ?? c.id },
      now,
    );
    // A close comes back whole with its Undo (WI-160).
    const undo = stageUndo(app.id, app.stage, moved);
    return { kind: REQUEST_UNDO.change_stage, payload: undo.payload };
  },
  async reopen(_tx, _user, c) {
    c.snapshot.requestId = randomUUID();
  },
};
