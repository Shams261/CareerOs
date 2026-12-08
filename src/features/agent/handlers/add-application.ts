import 'server-only';
/** The application card (WI-118): a job application the owner tells Rumi about. */
import { randomUUID } from 'node:crypto';
import { db } from '@/server/db';
import { createApplicationIn } from '@/features/jobs/service';
import { quickAddInput } from '@/features/jobs/domain';
import { REQUEST_UNDO, requestArgs } from '../request-domain';
import { changed, refused, when, type CardHandler } from './card';
import { newRequestId } from './reopen';

export const addApplication: CardHandler = {
  async prepare({ user, today, card }, raw) {
    const a = raw as {
      company: string;
      role: string;
      stage?: 'SAVED' | 'APPLIED';
      appliedOn?: string;
    };
    if (a.appliedOn && a.appliedOn > today)
      return refused('An application is applied on a day that has come.');
    const same = await db().jobApplication.findFirst({
      where: {
        userId: user.id,
        company: { equals: a.company, mode: 'insensitive' },
        role: { equals: a.role, mode: 'insensitive' },
      },
      select: { id: true },
    });
    if (same)
      return refused(
        `${a.company} · ${a.role} is already in Jobs (application id ${same.id}).`,
      );
    return card(
      [
        `${a.company} · ${a.role}`,
        a.stage === 'SAVED'
          ? 'Saved, not applied yet'
          : `Applied ${a.appliedOn ? when(a.appliedOn, today) : 'today'}`,
      ],
      { requestId: randomUUID() },
    );
  },
  async apply({ tx, user, now }, c) {
    const a = requestArgs.add_application.parse(c.args);
    const same = await tx.jobApplication.findFirst({
      where: {
        userId: user.id,
        company: { equals: a.company, mode: 'insensitive' },
        role: { equals: a.role, mode: 'insensitive' },
      },
      select: { id: true },
    });
    if (same) throw new Error(changed);
    const app = await createApplicationIn(
      tx,
      user,
      quickAddInput.parse({
        requestId: c.snapshot.requestId ?? randomUUID(),
        company: a.company,
        role: a.role,
        stage: a.stage ?? 'APPLIED',
        appliedAt: a.appliedOn,
      }),
      now,
    );
    return { kind: REQUEST_UNDO.add_application, payload: { id: app.id } };
  },
  reopen: newRequestId,
};
