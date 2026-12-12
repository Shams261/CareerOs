import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '../src/generated/prisma/client';
import { createPgAdapter } from '../src/lib/database';
vi.mock('server-only', () => ({}));
const { client } = vi.hoisted(() => ({ client: { value: null as unknown } }));
vi.mock('@/server/db', () => ({ db: () => client.value }));
import {
  createApplication,
  recordRoundResult,
  scheduleRound,
} from '../src/features/jobs/service';
import { restore } from '../src/features/undo/service';

/** WI-168: "It was cancelled" and No-show have an Undo that runs once. */
const url = process.env.TEST_DATABASE_URL;
describe.skipIf(!url)(
  'an interview that did not happen can be taken back (WI-168)',
  () => {
    const prisma = new PrismaClient({ adapter: createPgAdapter(url!) });
    client.value = prisma;
    const user = { id: `wi168-${randomUUID()}`, timezone: 'America/Toronto' },
      other = { id: `wi168-${randomUUID()}`, timezone: 'America/Toronto' };
    const now = new Date('2026-12-11T15:00:00Z');
    beforeAll(async () => {
      for (const u of [user, other])
        await prisma.user.create({
          data: { ...u, name: 'WI-168', email: `${u.id}@example.com` },
        });
    });
    afterAll(async () => {
      await prisma.user.deleteMany({
        where: { id: { in: [user.id, other.id] } },
      });
      await prisma.$disconnect();
    });
    const round = async () => {
      const app = await createApplication(
        user,
        {
          requestId: randomUUID(),
          company: `Acme ${randomUUID().slice(0, 8)}`,
          role: 'Backend',
          stage: 'APPLIED',
        },
        now,
      );
      return scheduleRound(
        user,
        {
          requestId: randomUUID(),
          applicationId: app.id,
          title: 'Coding round',
          type: 'CODING',
          date: '2026-12-14',
          start: '14:00',
          end: '15:00',
          timezone: 'America/Toronto',
        },
        now,
      );
    };
    const undoOf = (r: unknown) =>
      (r as { undo?: { kind: string; payload: unknown } }).undo;

    for (const status of ['CANCELLED', 'NO_SHOW'] as const)
      it(`${status}: Undo schedules it again, once`, async () => {
        const r = await round();
        const done = await recordRoundResult(
          user,
          { requestId: randomUUID(), id: r.id, status },
          now,
        );
        const undo = undoOf(done);
        expect(undo?.kind).toBe('restore-round-status');
        const payload = JSON.parse(JSON.stringify(undo!.payload));
        // Another owner cannot use it.
        await expect(restore(other, undo!.kind, payload)).rejects.toThrow();
        await restore(user, undo!.kind, payload);
        const back = await prisma.interviewRound.findUniqueOrThrow({
          where: { id: r.id },
        });
        expect(back.status).toBe('SCHEDULED');
        expect(back.completedAt).toBeNull();
        // Twice: the result already changed, nothing is written.
        await expect(restore(user, undo!.kind, payload)).rejects.toThrow(
          'already changed',
        );
        const notes = await prisma.jobActivity.findMany({
          where: { interviewRoundId: r.id, type: 'INTERVIEW_RESULT' },
          select: { note: true },
        });
        expect(notes.map((n) => n.note)).toEqual(
          expect.arrayContaining(['Coding round: result undone']),
        );
      });

    it('a completed interview still has no such Undo (How did it go? has its own)', async () => {
      const r = await round();
      const done = await recordRoundResult(
        user,
        { requestId: randomUUID(), id: r.id, status: 'COMPLETED' },
        new Date('2026-12-14T21:00:00Z'),
      );
      expect(undoOf(done)).toBeUndefined();
    });
  },
);
