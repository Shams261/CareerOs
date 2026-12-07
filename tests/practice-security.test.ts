import { afterAll, beforeAll, describe, it, expect, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '../src/generated/prisma/client';
import { createPgAdapter } from '../src/lib/database';
vi.mock('server-only', () => ({}));
const { client } = vi.hoisted(() => ({ client: { value: null as unknown } }));
vi.mock('@/server/db', () => ({ db: () => client.value }));
import {
  recordAttempt,
  saveProblem,
  saveProblemNotes,
  saveTopic,
  setPatternComplete,
  setRevisionStep,
} from '../src/features/dsa/service';
import { removeProblem, unhideProblem } from '../src/features/deletes/service';
const url = process.env.TEST_DATABASE_URL;

/**
 * Owner scoping of Practice (from the final check of 2026-10-31): every write names the
 * signed-in owner, so another owner's problem is refused by every action, a revision status or
 * a pattern mark of mine never touches theirs (WI-155), and a link may only be http(s).
 */
describe.skipIf(!url)('practice owner scoping', () => {
  const prisma = new PrismaClient({ adapter: createPgAdapter(url!) });
  client.value = prisma;
  const a = { id: `ps-a-${randomUUID()}`, timezone: 'America/Toronto' },
    b = { id: `ps-b-${randomUUID()}`, timezone: 'America/Toronto' };
  const now = new Date('2026-10-31T14:00:00Z');
  let topicId = '',
    problemB = '',
    problemA = '';
  const attempt = (problemId: string) => ({
    problemId,
    requestId: randomUUID(),
    confidenceAfter: 'YELLOW',
    solvedIndependently: 'PARTIAL',
  });
  beforeAll(async () => {
    for (const u of [a, b])
      await prisma.user.create({
        data: {
          id: u.id,
          email: `${u.id}@example.com`,
          name: 'Test',
          timezone: u.timezone,
        },
      });
    const t = await saveTopic(a, {
      name: `ps-${a.id}`,
      status: 'LEARNING',
      ordering: 0,
      current: false,
    });
    topicId = t.id;
    const pb = await saveProblem(b, {
      title: 'Theirs',
      platform: 'LC',
      problemUrl: 'https://example.com/theirs',
      difficulty: 'EASY',
      topicId,
    });
    problemB = pb.id;
    await recordAttempt(b, attempt(problemB), now);
    const pa = await saveProblem(a, {
      title: 'Mine',
      platform: 'LC',
      problemUrl: 'https://example.com/mine',
      difficulty: 'EASY',
      topicId,
    });
    problemA = pa.id;
  });
  afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: { in: [a.id, b.id] } } });
    await prisma.dsaTopic.deleteMany({ where: { id: topicId } });
    await prisma.$disconnect();
  });
  it('refuses every write on another owner’s problem', async () => {
    await expect(recordAttempt(a, attempt(problemB), now)).rejects.toThrow();
    await expect(
      saveProblem(a, {
        id: problemB,
        title: 'Renamed by a',
        platform: 'LC',
        problemUrl: 'https://example.com/x',
        difficulty: 'EASY',
        topicId,
      }),
    ).rejects.toThrow();
    await expect(setRevisionStep(a, problemB, 1, true, now)).rejects.toThrow();
    await expect(saveProblemNotes(a, problemB, 'Mine now')).rejects.toThrow();
    await expect(removeProblem(a, problemB)).rejects.toThrow();
    await expect(unhideProblem(a, problemB)).rejects.toThrow();
    const theirs = await prisma.dsaProblem.findUniqueOrThrow({
      where: { id: problemB },
    });
    expect(theirs.title).toBe('Theirs');
    expect(theirs.attemptsCount).toBe(1);
    expect(theirs.revisionOutcomes).toEqual(['', '', '']);
    expect(theirs.notes).toBeNull();
    expect(theirs.hiddenAt).toBeNull();
  });
  // WI-155 (ADR-038): nothing settles a step any more; the owner's own marks are scoped.
  it('keeps my revision statuses and pattern marks to my own records', async () => {
    // b's step 1 (Nov 3) has passed by Nov 10: it stays Not completed, whoever reads.
    expect(
      (await prisma.dsaProblem.findUniqueOrThrow({ where: { id: problemB } }))
        .revisionOutcomes,
    ).toEqual(['', '', '']);
    await setRevisionStep(b, problemB, 2, true, now);
    expect(
      (await prisma.dsaProblem.findUniqueOrThrow({ where: { id: problemB } }))
        .revisionOutcomes,
    ).toEqual(['', 'done', '']);
    // A pattern marked complete by a is a's mark only.
    await setPatternComplete(a, topicId, true);
    expect(
      await prisma.patternCompletion.findMany({
        where: { topicId },
        select: { userId: true },
      }),
    ).toEqual([{ userId: a.id }]);
    await setPatternComplete(b, topicId, false);
    expect(await prisma.patternCompletion.count({ where: { topicId } })).toBe(
      1,
    );
    await setPatternComplete(a, topicId, false);
    expect(await prisma.patternCompletion.count({ where: { topicId } })).toBe(
      0,
    );
  });
  it('keeps a hostile title as text and refuses a javascript: or credentialed link', async () => {
    const saved = await saveProblem(a, {
      id: problemA,
      title: '<img src=x onerror=alert(1)>',
      platform: 'LC',
      problemUrl: 'https://example.com/mine',
      difficulty: 'EASY',
      topicId,
    });
    expect(saved.title).toBe('<img src=x onerror=alert(1)>');
    for (const bad of [
      'javascript:alert(1)',
      'https://user:secret@example.com/x',
      'ftp://example.com/x',
    ])
      await expect(
        saveProblem(a, {
          id: problemA,
          title: 'Mine',
          platform: 'LC',
          problemUrl: bad,
          difficulty: 'EASY',
          topicId,
        }),
      ).rejects.toThrow();
  });
  it('refuses a revision status before the first solve and a step that is not 1 to 3', async () => {
    await expect(setRevisionStep(a, problemA, 1, true, now)).rejects.toThrow(
      'Revision dates start when you solve it.',
    );
    await recordAttempt(a, attempt(problemA), now);
    await expect(setRevisionStep(a, problemA, 0, true, now)).rejects.toThrow();
    await expect(setRevisionStep(a, problemA, 4, true, now)).rejects.toThrow();
    await expect(
      setRevisionStep(a, problemA, 1.5, true, now),
    ).rejects.toThrow();
    // Any order, and back again.
    await setRevisionStep(a, problemA, 3, true, now);
    await setRevisionStep(a, problemA, 1, true, now);
    await setRevisionStep(a, problemA, 3, false, now);
    expect(
      (await prisma.dsaProblem.findUniqueOrThrow({ where: { id: problemA } }))
        .revisionOutcomes,
    ).toEqual(['done', '', '']);
  });
  it('a double press of the same status sets the step once', async () => {
    const p = await saveProblem(a, {
      title: 'Twice',
      platform: 'LC',
      problemUrl: '',
      difficulty: 'EASY',
      topicId,
    });
    await recordAttempt(a, attempt(p.id), now);
    const results = await Promise.allSettled([
      setRevisionStep(a, p.id, 1, true, now),
      setRevisionStep(a, p.id, 1, true, now),
    ]);
    const state = await prisma.dsaProblem.findUniqueOrThrow({
      where: { id: p.id },
    });
    expect(state.revisionOutcomes).toEqual(['done', '', '']);
    expect(state.revisionStage).toBe(1);
    expect(results.every((r) => r.status === 'fulfilled')).toBe(true);
  });
});
