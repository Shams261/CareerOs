import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '../src/generated/prisma/client';
import { createPgAdapter } from '../src/lib/database';
vi.mock('server-only', () => ({}));
const { client } = vi.hoisted(() => ({ client: { value: null as unknown } }));
vi.mock('@/server/db', () => ({ db: () => client.value }));
import {
  dsaSnapshot,
  saveProblem,
  saveTopic,
  setCurrentTopic,
  setPatternComplete,
} from '../src/features/dsa/service';
import { currentStudy } from '../src/features/dsa/workspace';
import { exportOwnerData } from '../src/server/export';

/**
 * WI-168: Start and Mark done name the pattern in a phase, under the owner lock, and the
 * snapshot, the current study and the export read them back.
 */
const url = process.env.TEST_DATABASE_URL;
describe.skipIf(!url)('Practice marks per phase (WI-168)', () => {
  const prisma = new PrismaClient({ adapter: createPgAdapter(url!) });
  client.value = prisma;
  const user = { id: `wi168-${randomUUID()}`, timezone: 'America/Toronto' };
  const other = { id: `wi168-${randomUUID()}`, timezone: 'America/Toronto' };
  let topicId: string;
  beforeAll(async () => {
    await prisma.user.createMany({
      data: [user, other].map((u) => ({
        id: u.id,
        email: `${u.id}@example.com`,
        name: 'WI-168',
      })),
    });
    const topic = await saveTopic(user, {
      name: user.id,
      status: 'LEARNING',
      ordering: 0,
      current: false,
    });
    topicId = topic.id;
    for (const [title, phase] of [
      ['Essentials one', 'ESSENTIALS'],
      ['Variations one', 'VARIATIONS'],
    ] as const)
      await saveProblem(user, {
        title,
        platform: 'LeetCode',
        problemUrl: '',
        difficulty: 'EASY',
        topicId,
        phase,
      });
  });
  afterAll(async () => {
    await prisma.user.deleteMany({
      where: { id: { in: [user.id, other.id] } },
    });
    await prisma.dsaTopic.deleteMany({ where: { id: topicId } });
    await prisma.$disconnect();
  });
  const stored = async () =>
    prisma.user.findUniqueOrThrow({
      where: { id: user.id },
      select: { currentDsaTopicId: true, currentDsaPhase: true },
    });
  const studyNow = async () => {
    const s = await dsaSnapshot(user);
    return currentStudy({
      problems: s.problems,
      topics: s.topics,
      lessons: [],
      currentTopicId: s.currentTopic?.id ?? null,
      currentPhase: s.currentPhase,
      completed: s.completed,
    });
  };

  it('makes the pattern in the phase pressed the current study', async () => {
    await setCurrentTopic(user, topicId, 'VARIATIONS');
    expect(await stored()).toEqual({
      currentDsaTopicId: topicId,
      currentDsaPhase: 'VARIATIONS',
    });
    expect((await dsaSnapshot(user)).currentPhase).toBe('VARIATIONS');
    expect(await studyNow()).toMatchObject({
      topic: { id: topicId },
      phase: 'VARIATIONS',
      next: { title: 'Variations one' },
    });
    // A word that is not a phase is none: where the pattern is worked.
    await setCurrentTopic(user, topicId, 'LATER');
    expect((await stored()).currentDsaPhase).toBeNull();
    expect((await studyNow())?.phase).toBe('ESSENTIALS');
    // The Topics form's "Current topic" names no phase, and taking it away clears both.
    await setCurrentTopic(user, topicId, 'ADVANCED');
    const topic = await prisma.dsaTopic.findUniqueOrThrow({
      where: { id: topicId },
    });
    await saveTopic(user, { ...topic, current: true });
    expect(await stored()).toEqual({
      currentDsaTopicId: topicId,
      currentDsaPhase: null,
    });
    await setCurrentTopic(user, topicId, 'ESSENTIALS');
    await saveTopic(user, { ...topic, current: false });
    expect(await stored()).toEqual({
      currentDsaTopicId: null,
      currentDsaPhase: null,
    });
  });

  it('marks one phase done and Not done, the other phase and the other owner untouched', async () => {
    const problems = await prisma.dsaProblem.findMany({
      where: { userId: user.id },
      orderBy: { id: 'asc' },
    });
    await setPatternComplete(user, topicId, true, 'VARIATIONS');
    // Twice is still one mark.
    await setPatternComplete(user, topicId, true, 'VARIATIONS');
    await setPatternComplete(user, topicId, true, 'ESSENTIALS');
    expect((await dsaSnapshot(user)).completed).toEqual(
      new Set([`${topicId}:VARIATIONS`, `${topicId}:ESSENTIALS`]),
    );
    // Another owner's Not done leaves mine.
    await setPatternComplete(other, topicId, false, 'VARIATIONS');
    await setPatternComplete(user, topicId, false, 'ESSENTIALS');
    expect((await dsaSnapshot(user)).completed).toEqual(
      new Set([`${topicId}:VARIATIONS`]),
    );
    await setCurrentTopic(user, topicId, 'VARIATIONS');
    expect(await studyNow()).toMatchObject({
      phase: 'VARIATIONS',
      marked: true,
      next: null,
    });
    // The export holds the mark with its phase and the phase in study.
    const data = await exportOwnerData(user.id);
    expect(
      data.dsa.patternCompletions.map((c) => [c.topicId, c.phase]),
    ).toEqual([[topicId, 'VARIATIONS']]);
    expect(data.user).toMatchObject({
      currentDsaTopicId: topicId,
      currentDsaPhase: 'VARIATIONS',
    });
    // A mark changes no problem.
    expect(
      await prisma.dsaProblem.findMany({
        where: { userId: user.id },
        orderBy: { id: 'asc' },
      }),
    ).toEqual(problems);
    // Without a phase (a workspace without phases) the mark is Essentials.
    await setPatternComplete(user, topicId, true);
    expect(
      await prisma.patternCompletion.findMany({
        where: { userId: user.id },
        select: { phase: true },
        orderBy: { phase: 'asc' },
      }),
    ).toEqual([{ phase: 'ESSENTIALS' }, { phase: 'VARIATIONS' }]);
    expect(
      await prisma.patternCompletion.count({ where: { userId: other.id } }),
    ).toBe(0);
  });
});
