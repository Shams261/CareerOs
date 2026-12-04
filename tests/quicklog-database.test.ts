import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '../src/generated/prisma/client';
import { createPgAdapter } from '../src/lib/database';
vi.mock('server-only', () => ({}));
const { client } = vi.hoisted(() => ({ client: { value: null as unknown } }));
vi.mock('@/server/db', () => ({ db: () => client.value }));
import {
  logWork,
  quickAttempt,
  startTarget,
} from '../src/features/quicklog/service';
import { execute } from '../src/features/execution/service';
import { saveBlock } from '../src/features/schedule/editing';
import { saveProblem, saveTopic } from '../src/features/dsa/service';
import { finishedSession } from '../src/features/dsa/page-data';

const url = process.env.TEST_DATABASE_URL;
describe.skipIf(!url)('logging in one tap (WI-149)', () => {
  const prisma = new PrismaClient({ adapter: createPgAdapter(url!) });
  client.value = prisma;
  const user = { id: `ql-${randomUUID()}`, timezone: 'America/Toronto' };
  const other = { id: `ql-${randomUUID()}`, timezone: 'America/Toronto' };
  // 10:00 in Toronto on Thursday 3 December 2026.
  const at = (minutes: number) =>
    new Date(+new Date('2026-12-03T15:00:00Z') + minutes * 60_000);
  let topicId: string;
  let problemId: string;
  let lessonId: string;
  let questionId: string;
  const blocks = (userId = user.id) =>
    prisma.timeBlock.findMany({
      where: { dailyPlan: { userId } },
      orderBy: { plannedStart: 'asc' },
      include: { sessions: { orderBy: { startedAt: 'asc' } } },
    });

  beforeAll(async () => {
    for (const u of [user, other])
      await prisma.user.create({
        data: { id: u.id, email: `${u.id}@example.com`, name: 'Test' },
      });
    topicId = (
      await saveTopic(user, {
        name: `Quick log ${randomUUID().slice(0, 8)}`,
        status: 'LEARNING',
        ordering: 0,
        current: false,
      })
    ).id;
    problemId = (
      await saveProblem(user, {
        title: 'Two Sum',
        platform: 'LeetCode',
        problemUrl: '',
        difficulty: 'EASY',
        topicId,
      })
    ).id;
    const roadmap = await prisma.roadmap.create({
      data: { userId: user.id, title: 'My roadmap' },
    });
    lessonId = (
      await prisma.roadmapItem.create({
        data: {
          userId: user.id,
          roadmapId: roadmap.id,
          section: 'Week 1',
          title: 'Caching basics',
        },
      })
    ).id;
    questionId = (
      await prisma.roadmapItem.create({
        data: {
          userId: user.id,
          roadmapId: roadmap.id,
          section: 'Week 1',
          kind: 'QUESTION',
          title: '1. Two Sum',
          dsaProblemId: problemId,
        },
      })
    ).id;
  });
  afterAll(async () => {
    for (const u of [user, other]) {
      await prisma.dsaProblem.deleteMany({ where: { userId: u.id } });
      await prisma.user.delete({ where: { id: u.id } });
    }
    await prisma.dsaTopic.delete({ where: { id: topicId } });
    await prisma.$disconnect();
  });

  it('Start from a problem makes the block and the running session together', async () => {
    const run = await startTarget(
      user,
      { target: `problem:${problemId}`, minutes: '25' },
      at(0),
    );
    const [block] = await blocks();
    expect(run).toEqual({ blockId: block.id, minutes: 25 });
    expect(block).toMatchObject({
      title: 'Two Sum',
      category: 'DSA',
      status: 'IN_PROGRESS',
      dsaProblemId: problemId,
      roadmapItemId: null,
      plannedStart: at(0),
      plannedEnd: at(25),
    });
    expect(block.sessions).toHaveLength(1);
    expect(block.sessions[0]).toMatchObject({
      startedAt: at(0),
      endedAt: null,
    });
    // One session at a time: a second Start is refused and leaves no stray block.
    await expect(
      startTarget(user, { target: `lesson:${lessonId}` }, at(5)),
    ).rejects.toThrow('Another session is running');
    expect(await blocks()).toHaveLength(1);
    // Another owner cannot start this owner's problem or lesson.
    await expect(
      startTarget(other, { target: `problem:${problemId}` }, at(5)),
    ).rejects.toThrow('Problem not found');
    await expect(
      startTarget(other, { target: `lesson:${lessonId}` }, at(5)),
    ).rejects.toThrow('Lesson not found');
    await expect(
      startTarget(user, { target: 'round:abc' }, at(5)),
    ).rejects.toThrow();
    expect(await blocks(other.id)).toEqual([]);
  });

  it('one tap after the session saves the attempt with the session’s own minutes', async () => {
    const [block] = await blocks();
    await execute(user, block.id, 'complete', '', at(24));
    // The card shows the finished session only to its owner and only for its problem.
    expect(await finishedSession(user, block.id, problemId)).toEqual({
      blockId: block.id,
      minutes: 24,
    });
    expect(await finishedSession(other, block.id, problemId)).toBeNull();
    expect(await finishedSession(user, block.id, 'another-problem')).toBeNull();
    expect(await finishedSession(user, undefined, problemId)).toBeNull();

    const requestId = randomUUID();
    const attempt = await quickAttempt(
      user,
      { problemId, requestId, result: 'YES', blockId: block.id },
      at(25),
    );
    const session = (await blocks())[0].sessions[0];
    expect(attempt).toMatchObject({
      solvedIndependently: 'YES',
      confidenceAfter: 'GREEN',
      durationMinutes: 24,
      actualSessionId: session.id,
    });
    const problem = await prisma.dsaProblem.findUniqueOrThrow({
      where: { id: problemId },
    });
    expect(problem).toMatchObject({ confidence: 'GREEN', attemptsCount: 1 });
    // The first solve starts the 3 · 7 · 14 ladder, as a detailed attempt does.
    expect(problem.nextRevisionAt?.toISOString().slice(0, 10)).toBe(
      '2026-12-06',
    );
    // A second press of the same submission saves nothing more.
    const again = await quickAttempt(
      user,
      { problemId, requestId, result: 'YES', blockId: block.id },
      at(26),
    );
    expect(again.id).toBe(attempt.id);
    expect(await prisma.dsaAttempt.count({ where: { userId: user.id } })).toBe(
      1,
    );
    // Time is counted once: the block has one session, and nothing was added by the attempt.
    expect((await blocks())[0].sessions).toHaveLength(1);
    // The session is spent: a reload of the address offers nothing, and a stale page's
    // press saves the attempt alone, without the same minutes a second time.
    expect(await finishedSession(user, block.id, problemId)).toBeNull();
    const stale = await quickAttempt(
      user,
      { problemId, requestId: randomUUID(), result: 'YES', blockId: block.id },
      at(27),
    );
    expect(stale).toMatchObject({
      durationMinutes: null,
      actualSessionId: null,
    });
    await expect(
      quickAttempt(
        other,
        { problemId, requestId: randomUUID(), result: 'NO' },
        at(26),
      ),
    ).rejects.toThrow('Problem not found');
  });

  it('the block that is on now takes the target instead of a second block', async () => {
    // A routine-like block, 11:00 to 12:30, with no target.
    await saveBlock(
      user,
      {
        title: 'DSA practice',
        category: 'DSA',
        priority: 2,
        day: '2026-12-03',
        endDay: '2026-12-03',
        startLocal: '11:00',
        endLocal: '12:30',
      },
      false,
    );
    const before = await blocks();
    // The question item of a roadmap is its problem.
    const run = await startTarget(
      user,
      { target: `lesson:${questionId}`, minutes: 45 },
      at(70),
    );
    const after = await blocks();
    expect(after).toHaveLength(before.length);
    const live = after.find((b) => b.id === run.blockId)!;
    expect(live).toMatchObject({
      title: 'DSA practice',
      status: 'IN_PROGRESS',
      dsaProblemId: problemId,
    });
    await execute(user, live.id, 'complete', '', at(100));
  });

  it('with no session, the time spent is logged with the answer, and never twice', async () => {
    const count = (await blocks()).length;
    const attempt = await quickAttempt(
      user,
      { problemId, requestId: randomUUID(), result: 'PARTIAL', minutes: '45' },
      at(200),
    );
    const all = await blocks();
    expect(all).toHaveLength(count + 1);
    const logged = all.at(-1)!;
    expect(logged).toMatchObject({
      title: 'Two Sum',
      status: 'COMPLETED',
      dsaProblemId: problemId,
      plannedStart: at(155),
      plannedEnd: at(200),
      completedAt: at(200),
    });
    expect(logged.sessions).toHaveLength(1);
    expect(logged.sessions[0]).toMatchObject({
      startedAt: at(155),
      endedAt: at(200),
    });
    expect(attempt).toMatchObject({
      solvedIndependently: 'PARTIAL',
      confidenceAfter: 'YELLOW',
      durationMinutes: 45,
      actualSessionId: logged.sessions[0].id,
    });
    // Minutes that reach into time already recorded are refused, and nothing is written.
    const attempts = await prisma.dsaAttempt.count({
      where: { userId: user.id },
    });
    await expect(
      quickAttempt(
        user,
        { problemId, requestId: randomUUID(), result: 'NO', minutes: 60 },
        at(230),
      ),
    ).rejects.toThrow('overlaps time already recorded until 13:20');
    expect(await blocks()).toHaveLength(count + 1);
    expect(await prisma.dsaAttempt.count({ where: { userId: user.id } })).toBe(
      attempts,
    );
    // Without minutes it is the attempt alone.
    const plain = await quickAttempt(
      user,
      { problemId, requestId: randomUUID(), result: 'NO', minutes: '' },
      at(231),
    );
    expect(plain).toMatchObject({
      confidenceAfter: 'RED',
      durationMinutes: null,
      actualSessionId: null,
    });
    expect(await blocks()).toHaveLength(count + 1);
  });

  it('"Log what I did" is a finished block with its time, in three answers', async () => {
    const count = (await blocks()).length;
    const made = await logWork(
      user,
      { title: '  Interview prep  ', category: 'JOB_SEARCH', minutes: '90' },
      at(400),
    );
    const all = await blocks();
    expect(all).toHaveLength(count + 1);
    const logged = all.find((b) => b.id === made.blockId)!;
    expect(logged).toMatchObject({
      title: 'Interview prep',
      category: 'JOB_SEARCH',
      status: 'COMPLETED',
      dsaProblemId: null,
      roadmapItemId: null,
      plannedStart: at(310),
      plannedEnd: at(400),
    });
    expect(logged.sessions).toHaveLength(1);
    expect(logged.sessions[0].id).toBe(made.sessionId);
    // It needs a title and a sane length, and never overlaps recorded time.
    await expect(
      logWork(user, { title: ' ', category: 'DSA', minutes: 30 }, at(500)),
    ).rejects.toThrow();
    await expect(
      logWork(user, { title: 'x', category: 'DSA', minutes: 2 }, at(500)),
    ).rejects.toThrow();
    await expect(
      logWork(user, { title: 'More', category: 'DSA', minutes: 120 }, at(430)),
    ).rejects.toThrow('overlaps time already recorded');
    expect(await blocks()).toHaveLength(count + 1);
    // While a session runs, logging waits for it.
    await startTarget(user, { target: `lesson:${lessonId}` }, at(500));
    const live = (await blocks()).at(-1)!;
    expect(live).toMatchObject({
      title: 'Caching basics',
      category: 'TECHNICAL',
      roadmapItemId: lessonId,
      dsaProblemId: null,
    });
    await expect(
      logWork(user, { title: 'Other', category: 'DSA', minutes: 30 }, at(520)),
    ).rejects.toThrow('A session is running');
    await execute(user, live.id, 'complete', '', at(525));
    // Starting a lesson marks nothing on it: done is the owner's own press.
    expect(
      (await prisma.roadmapItem.findUniqueOrThrow({ where: { id: lessonId } }))
        .status,
    ).toBe('NOT_STARTED');
  });

  it('logs work at the time it ended, with no kind asked, and never a time still to come (WI-152)', async () => {
    // 20:00 now; the reading was done before breakfast and ended at 08:30.
    const made = await logWork(
      other,
      { title: 'Morning reading', minutes: '45', endLocal: '08:30' },
      at(600),
    );
    const [logged] = await blocks(other.id);
    expect(logged).toMatchObject({
      id: made.blockId,
      title: 'Morning reading',
      // No kind was given: it is never assumed to be DSA.
      category: 'OTHER',
      status: 'COMPLETED',
      plannedStart: new Date('2026-12-03T12:45:00Z'),
      plannedEnd: new Date('2026-12-03T13:30:00Z'),
    });
    expect(logged.sessions).toMatchObject([
      {
        startedAt: new Date('2026-12-03T12:45:00Z'),
        endedAt: new Date('2026-12-03T13:30:00Z'),
      },
    ]);
    await expect(
      logWork(
        other,
        { title: 'Later', minutes: '30', endLocal: '23:00' },
        at(600),
      ),
    ).rejects.toThrow('That end time is later than now');
    // Time is never counted twice: a second entry over the same morning is refused, and
    // the message says until when the recorded time runs.
    await expect(
      logWork(
        other,
        { title: 'Same morning', minutes: '30', endLocal: '08:15' },
        at(600),
      ),
    ).rejects.toThrow('overlaps time already recorded until 08:30');
    expect(await blocks(other.id)).toHaveLength(1);
  });
});
