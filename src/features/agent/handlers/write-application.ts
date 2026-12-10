import 'server-only';
/**
 * An application by words, at once since WI-162 (decision D2): `createApplicationIn`, Undo
 * removes it. The same company and role is refused (it is in Jobs); the same company with
 * another role is shown as a card naming the one already there, for the owner to press.
 */
import { randomUUID } from 'node:crypto';
import { createApplicationIn } from '@/features/jobs/service';
import { quickAddInput } from '@/features/jobs/domain';
import { WRITE_UNDO, applicationArgs } from '../write-domain';
import { action, refused, type WriteHandler } from './write';

export const writeApplication: WriteHandler = {
  async run({ tx, user, now, today }, args) {
    const a = applicationArgs.parse(args);
    if (a.appliedOn && a.appliedOn > today)
      return refused('An application is applied on a day that has come.');
    const same = await tx.jobApplication.findMany({
      where: {
        userId: user.id,
        company: { equals: a.company, mode: 'insensitive' },
      },
      select: { id: true, role: true },
    });
    const exact = same.find(
      (s) => s.role.toLowerCase() === a.role.toLowerCase(),
    );
    if (exact)
      return refused(
        `${a.company} · ${a.role} is already in Jobs (application id ${exact.id}).`,
      );
    if (same.length)
      return {
        result: {
          shown: true,
          note: `${a.company} is already in Jobs as ${same[0].role}. Shown as a card; nothing is added until the owner presses it.`,
        },
        card: {
          id: randomUUID(),
          kind: 'add_application',
          args: a,
          summary: [
            `${a.company} · ${a.role}`,
            `Already in Jobs: ${a.company} · ${same[0].role}`,
          ],
          snapshot: { requestId: randomUUID() },
          status: 'shown',
        },
      };
    const app = await createApplicationIn(
      tx,
      user,
      quickAddInput.parse({
        requestId: randomUUID(),
        company: a.company,
        role: a.role,
        stage: a.stage ?? 'APPLIED',
        appliedAt: a.appliedOn,
      }),
      now,
    );
    return {
      result: { done: true, added: 'application', applicationId: app.id },
      action: action(
        'add_application',
        'Application added',
        `${a.company} · ${a.role}`,
        { kind: WRITE_UNDO.add_application, payload: { id: app.id } },
      ),
    };
  },
};
