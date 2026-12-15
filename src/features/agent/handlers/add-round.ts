import 'server-only';
/** The interview card (WI-118): a round on an application, at a local day and time. */
import { randomUUID } from 'node:crypto';
import { db } from '@/server/db';
import { localInstant } from '@/lib/time';
import { clockOf } from '@/lib/time-input';
import { isTestNamed } from '@/lib/test-data';
import { scheduleRoundIn } from '@/features/jobs/service';
import { isOpen, roundInput } from '@/features/jobs/domain';
import { typeLabel } from '@/features/jobs/formats';
import { REQUEST_UNDO, requestArgs } from '../request-domain';
import { changed, refused, when, type CardHandler } from './card';
import { newRequestId } from './reopen';

export const addRound: CardHandler = {
  async prepare({ user, now, zone, today, card }, raw) {
    const a = raw as {
      applicationId: string;
      type: keyof typeof typeLabel;
      day: string;
      start: string;
      end?: string;
      title?: string;
    };
    const app = await db().jobApplication.findFirst({
      where: { id: a.applicationId, userId: user.id },
      select: { company: true, role: true, stage: true },
    });
    if (!app || isTestNamed(app.company, app.role))
      return refused('That application is not in Jobs.');
    if (!isOpen(app.stage))
      return refused(
        'That application is closed; the owner reopens it in Jobs.',
      );
    if (localInstant(a.day, a.start, zone) <= now)
      return refused(
        'That time has passed; ask the owner for the day and time.',
      );
    if (a.end && a.end <= a.start)
      return refused('The end comes before the start.');
    return card(
      [
        `${app.company} · ${app.role}`,
        a.title ? `${typeLabel[a.type]} · ${a.title}` : typeLabel[a.type],
        `${when(a.day, today)} · ${clockOf(a.start)}${a.end ? `–${clockOf(a.end)}` : ''}`,
      ],
      { stage: app.stage, requestId: randomUUID() },
    );
  },
  async apply({ tx, user, now, zone }, c) {
    const a = requestArgs.add_round.parse(c.args);
    const app = await tx.jobApplication.findFirst({
      where: { id: a.applicationId, userId: user.id },
      select: { id: true, stage: true },
    });
    if (!app || app.stage !== c.snapshot.stage) throw new Error(changed);
    if (localInstant(a.day, a.start, zone) <= now)
      throw new Error('That time has passed. Ask again for another time.');
    const round = await scheduleRoundIn(
      tx,
      user,
      roundInput.parse({
        requestId: c.snapshot.requestId ?? randomUUID(),
        applicationId: app.id,
        type: a.type,
        title: a.title,
        date: a.day,
        start: a.start,
        end: a.end,
        timezone: zone,
      }),
      now,
    );
    return { kind: REQUEST_UNDO.add_round, payload: { id: round.id } };
  },
  reopen: newRequestId,
};
