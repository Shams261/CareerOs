import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '../src/generated/prisma/client';
import { createPgAdapter } from '../src/lib/database';
vi.mock('server-only', () => ({}));
const { client } = vi.hoisted(() => ({ client: { value: null as unknown } }));
vi.mock('@/server/db', () => ({ db: () => client.value }));
import {
  saveTopic,
  saveProblem,
  saveProblemNotes,
  recordAttempt,
  dsaSnapshot,
  setCurrentTopic,
  setPatternComplete,
  setRevisionStep,
} from '../src/features/dsa/service';
import { processNotifications } from '../src/features/notifications/service';
import { currentStudy, dueQueue } from '../src/features/dsa/workspace';
import { startLadder } from '../src/features/dsa/domain';
import { exportOwnerData } from '../src/server/export';
const url = process.env.TEST_DATABASE_URL;
describe.skipIf(!url)('DSA PostgreSQL integrity', () => {
  const prisma = new PrismaClient({
    adapter: createPgAdapter(url!),
  });
  client.value = prisma;
  const user = { id: `dsa-${randomUUID()}`, timezone: 'America/Toronto' },
    other = `dsa-${randomUUID()}`;
  const topicIds: string[] = [];
  let topicId: string;
  const now = new Date('2026-09-24T14:00:00Z');
  const fresh = async () =>
    saveProblem(user, {
      title: 'Window',
      platform: 'Custom',
      problemUrl: 'https://example.com/problem',
      difficulty: 'MEDIUM',
      topicId,
    });
  const input = (
    id: string,
    confidenceAfter = 'RED',
    solvedIndependently = 'NO',
  ) => ({
    problemId: id,
    requestId: randomUUID(),
    confidenceAfter,
    solvedIndependently,
    notes: 'Learned',
    mistake: 'Boundary',
  });
  beforeAll(async () => {
    await prisma.user.createMany({
      data: [
        { ...user, email: `${user.id}@example.com`, name: 'DSA test' },
        { id: other, email: `${other}@example.com`, name: 'Other' },
      ],
    });
    const topic = await saveTopic(user, {
      name: user.id,
      status: 'LEARNING',
      ordering: 0,
      current: true,
    });
    topicId = topic.id;
    topicIds.push(topicId);
  });
  afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: { in: [user.id, other] } } });
    await prisma.dsaTopic.deleteMany({ where: { id: { in: topicIds } } });
    await prisma.$disconnect();
  });
  it('has one current topic under competing updates and clears a paused topic', async () => {
    const t = await saveTopic(user, {
      name: `${user.id}-two`,
      status: 'LEARNING',
      ordering: 1,
      current: true,
    });
    topicIds.push(t.id);
    await Promise.all([
      saveTopic(user, {
        id: topicId,
        name: user.id,
        status: 'LEARNING',
        ordering: 0,
        current: true,
      }),
      saveTopic(user, {
        id: t.id,
        name: `${user.id}-two`,
        status: 'LEARNING',
        ordering: 1,
        current: true,
      }),
    ]);
    const selected = (
      await prisma.user.findUniqueOrThrow({ where: { id: user.id } })
    ).currentDsaTopicId!;
    const topic = await prisma.dsaTopic.findUniqueOrThrow({
      where: { id: selected },
    });
    await saveTopic(user, { ...topic, current: false, status: 'PAUSED' });
    expect((await dsaSnapshot(user)).currentTopic).toBeNull();
    await expect(
      saveTopic(user, { ...topic, current: true, status: 'PAUSED' }),
    ).rejects.toThrow('current topic');
  });
  it('starts a Not started topic when it is made current, and keeps refusing a paused one (WI-091)', async () => {
    const t = await saveTopic(user, {
      name: `${user.id}-fresh`,
      status: 'NOT_STARTED',
      ordering: 5,
      current: false,
    });
    topicIds.push(t.id);
    const made = await setCurrentTopic(user, t.id);
    expect(made.status).toBe('LEARNING');
    expect(
      (await prisma.user.findUniqueOrThrow({ where: { id: user.id } }))
        .currentDsaTopicId,
    ).toBe(t.id);
    await saveTopic(user, { ...made, current: false, status: 'PAUSED' });
    await expect(setCurrentTopic(user, t.id)).rejects.toThrow('current topic');
    await setCurrentTopic(user, topicId);
  });
  it('never renames a pattern the manifest finds by name; a custom topic still can be (WI-154)', async () => {
    // A curriculum pattern is a shared row: found or made here, and left as it was.
    const existing = await prisma.dsaTopic.findUnique({
      where: { name: 'Two Pointers' },
    });
    const pattern =
      existing ??
      (await prisma.dsaTopic.create({ data: { name: 'Two Pointers' } }));
    if (!existing) topicIds.push(pattern.id);
    await expect(
      saveTopic(user, {
        id: pattern.id,
        name: 'Two pointers (mine)',
        status: pattern.status,
        ordering: pattern.ordering,
        current: false,
      }),
    ).rejects.toThrow(
      "This pattern's name comes from the curriculum and can't be changed.",
    );
    const after = await prisma.dsaTopic.findUniqueOrThrow({
      where: { id: pattern.id },
    });
    expect(after.name).toBe('Two Pointers');
    expect(after.updatedAt).toEqual(pattern.updatedAt);
    // Its form sends the name unchanged with Status and order: that is still saved.
    await expect(
      saveTopic(user, {
        id: pattern.id,
        name: 'Two Pointers',
        status: pattern.status,
        ordering: pattern.ordering,
        current: false,
      }),
    ).resolves.toMatchObject({ name: 'Two Pointers' });
    // The owner's own topic is theirs to rename.
    const own = await saveTopic(user, {
      name: `${user.id}-own`,
      status: 'LEARNING',
      ordering: 7,
      current: false,
    });
    topicIds.push(own.id);
    await expect(
      saveTopic(user, {
        id: own.id,
        name: `${user.id}-renamed`,
        status: 'LEARNING',
        ordering: 7,
        current: false,
      }),
    ).resolves.toMatchObject({ name: `${user.id}-renamed` });
  });
  it('saves a problem without a platform or a link (WI-091)', async () => {
    const p = await saveProblem(user, {
      title: 'From a book',
      platform: '',
      problemUrl: '',
      difficulty: 'EASY',
      topicId,
    });
    expect([p.platform, p.problemUrl]).toEqual(['Other', '']);
    await expect(
      saveProblem(user, {
        title: 'Bad',
        platform: '',
        problemUrl: 'javascript:alert(1)',
        difficulty: 'EASY',
        topicId,
      }),
    ).rejects.toThrow();
  });
  it('keeps arbitrary URLs, edits problems, and rejects unsafe links', async () => {
    const p = await fresh();
    const edited = await saveProblem(user, {
      ...p,
      title: 'Edited',
      problemUrl: 'https://custom.example.org/path?a=1',
    });
    expect(edited.problemUrl).toContain('custom.example.org');
    await expect(
      saveProblem(user, { ...p, problemUrl: 'javascript:alert(1)' }),
    ).rejects.toThrow();
    await expect(
      saveProblem(user, {
        ...p,
        problemUrl: 'https://password:secret@example.com',
      }),
    ).rejects.toThrow();
  });
  // WI-155 (ADR-038, the owner's brief of 2026-12-06) replaced the cases that asserted an
  // attempt revising the open step, Mark revised, Change revision date, Start revision, a step
  // settled as missed, the one-day slide and "Needed the solution" restarting the ladder.
  it('starts the ladder on the first attempt and never moves it; later attempts set no step', async () => {
    const day = (d: Date | null) => d?.toISOString().slice(0, 10) ?? null;
    const p = await fresh();
    await recordAttempt(user, input(p.id, 'YELLOW', 'PARTIAL'), now);
    let state = await prisma.dsaProblem.findUniqueOrThrow({
      where: { id: p.id },
    });
    expect(state.confidence).toBe('YELLOW');
    expect(day(state.revisionStartedOn)).toBe('2026-09-24');
    expect(day(state.nextRevisionAt)).toBe('2026-09-27');
    expect(state.revisionOutcomes).toEqual(['', '', '']);
    expect(state.lastAttemptedAt).toEqual(now);
    // On a step's day, after it, with the solution needed: an attempt only.
    for (const [at, c, s] of [
      ['2026-09-27T14:00:00Z', 'GREEN', 'YES'],
      ['2026-10-01T14:00:00Z', 'RED', 'NO'],
      ['2026-11-01T14:00:00Z', 'GREEN', 'YES'],
    ] as const)
      await recordAttempt(user, input(p.id, c, s), new Date(at));
    state = await prisma.dsaProblem.findUniqueOrThrow({ where: { id: p.id } });
    expect(state.attemptsCount).toBe(4);
    expect(day(state.revisionStartedOn)).toBe('2026-09-24');
    expect(state.revisionOutcomes).toEqual(['', '', '']);
    expect(day(state.nextRevisionAt)).toBe('2026-09-27');
    // Weeks later the steps are still Not completed and still due: nothing settled them.
    expect(
      dueQueue({ problems: [state] }, '2026-11-20').problems.map((x) => x.id),
    ).toEqual([p.id]);
  });
  it('sets a step Completed or Not completed by the owner only, in any order, with no attempt', async () => {
    const day = (d: Date | null) => d?.toISOString().slice(0, 10) ?? null;
    const p = await fresh();
    await recordAttempt(user, input(p.id), now);
    const attempts = await prisma.dsaAttempt.count({
      where: { userId: user.id },
    });
    const sessions = await prisma.actualSession.count({
      where: { userId: user.id },
    });
    let l = await setRevisionStep(user, p.id, 2, true, now);
    expect(l.steps.map((s) => s.done)).toEqual([false, true, false]);
    let state = await prisma.dsaProblem.findUniqueOrThrow({
      where: { id: p.id },
    });
    expect(state.revisionOutcomes).toEqual(['', 'done', '']);
    expect(state.revisionStage).toBe(1);
    expect(day(state.nextRevisionAt)).toBe('2026-09-27');
    l = await setRevisionStep(user, p.id, 1, true, now);
    state = await prisma.dsaProblem.findUniqueOrThrow({ where: { id: p.id } });
    expect(day(state.nextRevisionAt)).toBe('2026-10-08');
    // Reversible.
    l = await setRevisionStep(user, p.id, 2, false, now);
    expect(l.done).toBe(1);
    state = await prisma.dsaProblem.findUniqueOrThrow({ where: { id: p.id } });
    expect(state.revisionOutcomes).toEqual(['done', '', '']);
    expect(day(state.nextRevisionAt)).toBe('2026-10-01');
    // A status is no attempt and no session: nothing for the streak or the week.
    expect(await prisma.dsaAttempt.count({ where: { userId: user.id } })).toBe(
      attempts,
    );
    expect(
      await prisma.actualSession.count({ where: { userId: user.id } }),
    ).toBe(sessions);
    expect(state.attemptsCount).toBe(1);
    // Another owner can set nothing on it, and before a first solve nothing is set.
    await expect(
      setRevisionStep({ id: other, timezone: user.timezone }, p.id, 3, true),
    ).rejects.toThrow('workspace');
    await expect(
      setRevisionStep(user, (await fresh()).id, 1, true, now),
    ).rejects.toThrow('Revision dates start when you solve it.');
  });
  it('reads a ladder from before WI-155 without rewriting it, and the reminder counts it', async () => {
    const day = (d: Date | null) => d?.toISOString().slice(0, 10) ?? null;
    const p = await fresh();
    await prisma.dsaProblem.update({
      where: { id: p.id },
      data: {
        attemptsCount: 1,
        revisionStartedOn: new Date('2026-09-01'),
        revisionOutcomes: ['revised', 'missed'],
        // The third step's day, as the old rule stored it.
        nextRevisionAt: new Date('2026-09-15'),
      },
    });
    const { problems } = await dsaSnapshot(user);
    const read = problems.find((x) => x.id === p.id)!;
    // Step 2 (8 Sep) was "missed": not completed, so due.
    expect(
      dueQueue({ problems: [read] }, '2026-09-10').problems.map((x) => x.id),
    ).toEqual([p.id]);
    expect(
      (await prisma.dsaProblem.findUniqueOrThrow({ where: { id: p.id } }))
        .revisionOutcomes,
    ).toEqual(['revised', 'missed']);
    // The owner's first change writes the row in the new words.
    await setRevisionStep(user, p.id, 2, true, now);
    const state = await prisma.dsaProblem.findUniqueOrThrow({
      where: { id: p.id },
    });
    expect(state.revisionOutcomes).toEqual(['done', 'done', '']);
    expect(day(state.nextRevisionAt)).toBe('2026-09-15');
    // Out of the due set of the cases below.
    await setRevisionStep(user, p.id, 3, true, now);
  });
  it('marks a pattern complete and Not done again, changing no problem, attempt or lesson', async () => {
    const p = await fresh();
    await recordAttempt(user, input(p.id), now);
    const before = await prisma.dsaProblem.findMany({
      where: { userId: user.id },
      orderBy: { id: 'asc' },
    });
    const attempts = await prisma.dsaAttempt.count({
      where: { userId: user.id },
    });
    await setPatternComplete(user, topicId, true);
    // Twice is still one mark.
    await setPatternComplete(user, topicId, true);
    expect(
      await prisma.patternCompletion.count({ where: { userId: user.id } }),
    ).toBe(1);
    // WI-168: a mark names the pattern in a phase; with none named, Essentials.
    expect((await dsaSnapshot(user)).completed).toEqual(
      new Set([`${topicId}:ESSENTIALS`]),
    );
    expect(
      (await exportOwnerData(user.id)).dsa.patternCompletions.map(
        (c) => c.topicId,
      ),
    ).toEqual([topicId]);
    expect(
      await prisma.dsaProblem.findMany({
        where: { userId: user.id },
        orderBy: { id: 'asc' },
      }),
    ).toEqual(before);
    expect(await prisma.dsaAttempt.count({ where: { userId: user.id } })).toBe(
      attempts,
    );
    // Another owner's Not done leaves my mark; mine undoes it.
    await setPatternComplete(
      { id: other, timezone: user.timezone },
      topicId,
      false,
    );
    expect(
      await prisma.patternCompletion.count({ where: { userId: user.id } }),
    ).toBe(1);
    await setPatternComplete(user, topicId, false);
    expect((await dsaSnapshot(user)).completed).toEqual(new Set());
    await expect(
      setPatternComplete(user, 'no-such-topic', true),
    ).rejects.toThrow('Topic not found.');
  });
  it('makes the pattern pressed Start on the current study (WI-155)', async () => {
    const t = await saveTopic(user, {
      name: `${user.id}-study`,
      status: 'NOT_STARTED',
      ordering: 5,
      current: false,
    });
    topicIds.push(t.id);
    const q = await saveProblem(user, {
      title: 'Study me',
      platform: 'Custom',
      problemUrl: '',
      difficulty: 'EASY',
      topicId: t.id,
    });
    await setCurrentTopic(user, t.id);
    const snap = await dsaSnapshot(user);
    expect(snap.currentTopic?.id).toBe(t.id);
    expect(
      currentStudy({
        problems: snap.problems,
        topics: snap.topics,
        lessons: [],
        currentTopicId: snap.currentTopic?.id ?? null,
        completed: snap.completed,
      }),
    ).toMatchObject({ chosen: true, topic: { id: t.id }, next: { id: q.id } });
  });
  it('saves What I learned on the problem, the owner’s only', async () => {
    const p = await fresh();
    await saveProblemNotes(user, p.id, '  Sort first, then two pointers.  ');
    expect(
      (await prisma.dsaProblem.findUniqueOrThrow({ where: { id: p.id } }))
        .notes,
    ).toBe('Sort first, then two pointers.');
    // An edit that does not send the notes leaves them as they are.
    await saveProblem(user, {
      id: p.id,
      title: 'Window 2',
      platform: 'Custom',
      problemUrl: '',
      difficulty: 'EASY',
      topicId,
    });
    expect(
      (await prisma.dsaProblem.findUniqueOrThrow({ where: { id: p.id } }))
        .notes,
    ).toBe('Sort first, then two pointers.');
    await saveProblemNotes(user, p.id, '');
    expect(
      (await prisma.dsaProblem.findUniqueOrThrow({ where: { id: p.id } }))
        .notes,
    ).toBeNull();
    await expect(
      saveProblemNotes({ id: other, timezone: user.timezone }, p.id, 'x'),
    ).rejects.toThrow('workspace');
  });
  it('deduplicates concurrent retries and serializes separate attempts', async () => {
    const p = await fresh(),
      raw = input(p.id, 'GREEN', 'YES');
    const results = await Promise.all([
      recordAttempt(user, raw, now),
      recordAttempt(user, raw, now),
    ]);
    expect(results[0].id).toBe(results[1].id);
    expect(await prisma.dsaAttempt.count({ where: { problemId: p.id } })).toBe(
      1,
    );
    await expect(
      recordAttempt(user, { ...raw, notes: 'different' }, now),
    ).rejects.toThrow('already saved');
    await Promise.all([
      recordAttempt(user, input(p.id, 'GREEN', 'YES'), now),
      recordAttempt(user, input(p.id, 'GREEN', 'YES'), now),
    ]);
    const state = await prisma.dsaProblem.findUniqueOrThrow({
      where: { id: p.id },
    });
    expect(state.attemptsCount).toBe(3);
    // The first attempt started the ladder; the same-day ones are attempts only (WI-095).
    expect(state.revisionStage).toBe(0);
    // Three steps, none completed (WI-155: the owner sets each step's status).
    expect(state.revisionOutcomes).toEqual(['', '', '']);
  });
  it('rejects contradictory confidence and cross-owner writes without history', async () => {
    const p = await fresh();
    await expect(
      recordAttempt(user, input(p.id, 'GREEN', 'NO'), now),
    ).rejects.toThrow();
    await expect(
      recordAttempt({ id: other, timezone: user.timezone }, input(p.id), now),
    ).rejects.toThrow('workspace');
    await expect(
      setRevisionStep(
        { id: other, timezone: user.timezone },
        p.id,
        1,
        true,
        now,
      ),
    ).rejects.toThrow('workspace');
    expect(await prisma.dsaAttempt.count({ where: { problemId: p.id } })).toBe(
      0,
    );
    expect(
      (await prisma.dsaProblem.findUniqueOrThrow({ where: { id: p.id } }))
        .attemptsCount,
    ).toBe(0);
  });
  // WI-154 (ARCH-1) changed this rule on purpose: before it, any running DSA session was
  // linked, whatever problem its block was for. Now the running session is linked only when
  // its block is for this problem, or is for nothing and is DSA work.
  it('links a running session only when it is this problem’s time (WI-154)', async () => {
    const p = await fresh();
    const session = await prisma.actualSession.create({
      data: {
        userId: user.id,
        category: 'DSA',
        startedAt: new Date(+now - 60000),
      },
    });
    // A DSA session with no block, or a block for nothing: it may be this problem's time.
    const a = await recordAttempt(user, input(p.id), now);
    expect(a.actualSessionId).toBe(session.id);
    await prisma.actualSession.update({
      where: { id: session.id },
      data: { endedAt: now },
    });
    expect(
      (await recordAttempt(user, input(p.id), now)).actualSessionId,
    ).toBeNull();
    const work = await prisma.actualSession.create({
      data: { userId: user.id, category: 'WORK', startedAt: now },
    });
    expect(
      (await recordAttempt(user, input(p.id), now)).actualSessionId,
    ).toBeNull();
    await prisma.actualSession.update({
      where: { id: work.id },
      data: { endedAt: new Date(+now + 1000) },
    });
    // A DSA session whose block is for another problem is that problem's time, never this
    // one's; a session whose block is for this problem is, whatever its category.
    const q = await fresh();
    const plan = await prisma.dailyPlan.create({
      data: { userId: user.id, date: new Date('2026-09-24') },
    });
    const blockFor = (dsaProblemId: string | null, category: string) =>
      prisma.timeBlock.create({
        data: {
          dailyPlanId: plan.id,
          title: 'Block',
          category,
          plannedStart: new Date(+now + 2000),
          plannedEnd: new Date(+now + 3_600_000),
          dsaProblemId,
        },
      });
    const run = async (taskId: string, category: string, at: number) =>
      prisma.actualSession.create({
        data: {
          userId: user.id,
          taskId,
          category,
          startedAt: new Date(+now + at),
        },
      });
    const stop = (id: string, at: number) =>
      prisma.actualSession.update({
        where: { id },
        data: { endedAt: new Date(+now + at) },
      });
    const later = new Date(+now + 10_000);
    const forQ = await run((await blockFor(q.id, 'DSA')).id, 'DSA', 2000);
    expect(
      (await recordAttempt(user, input(p.id), later)).actualSessionId,
    ).toBeNull();
    expect(
      (await recordAttempt(user, input(q.id), later)).actualSessionId,
    ).toBe(forQ.id);
    await stop(forQ.id, 20_000);
    const forP = await run((await blockFor(p.id, 'GYM')).id, 'GYM', 30_000);
    expect(
      (await recordAttempt(user, input(p.id), new Date(+now + 40_000)))
        .actualSessionId,
    ).toBe(forP.id);
    await stop(forP.id, 50_000);
  });
  it('leaves unattempted problems unscheduled, preserving legacy counts', async () => {
    const p = await fresh();
    expect(p.nextRevisionAt).toBeNull();
    await expect(setRevisionStep(user, p.id, 1, true, now)).rejects.toThrow(
      'Revision dates start when you solve it.',
    );
    await prisma.dsaProblem.update({
      where: { id: p.id },
      data: { attemptsCount: 2, confidence: 'YELLOW' },
    });
    await recordAttempt(user, input(p.id, 'GREEN', 'YES'), now);
    expect(
      (await prisma.dsaProblem.findUniqueOrThrow({ where: { id: p.id } }))
        .attemptsCount,
    ).toBe(3);
    expect(await prisma.dsaAttempt.count({ where: { problemId: p.id } })).toBe(
      1,
    );
  });
  it('rolls back the inserted history when a summary update fails', async () => {
    const p = await fresh();
    // Inject a failure for this test problem only; PostgreSQL enforces actual rollback.
    await prisma.$executeRawUnsafe(
      `CREATE FUNCTION wi003_test_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.id = '${p.id}' THEN RAISE EXCEPTION 'Injected summary failure'; END IF; RETURN NEW; END $$`,
    );
    await prisma.$executeRawUnsafe(
      'CREATE TRIGGER wi003_test_failure BEFORE UPDATE ON "DsaProblem" FOR EACH ROW EXECUTE FUNCTION wi003_test_failure()',
    );
    try {
      await expect(recordAttempt(user, input(p.id), now)).rejects.toThrow();
      expect(
        await prisma.dsaAttempt.count({ where: { problemId: p.id } }),
      ).toBe(0);
      expect(
        (await prisma.dsaProblem.findUniqueOrThrow({ where: { id: p.id } }))
          .attemptsCount,
      ).toBe(0);
    } finally {
      await prisma.$executeRawUnsafe(
        'DROP TRIGGER wi003_test_failure ON "DsaProblem"',
      );
      await prisma.$executeRawUnsafe('DROP FUNCTION wi003_test_failure()');
    }
  });
  it('creates one daily inbox notification and honors disabled/empty preferences', async () => {
    await prisma.notificationPreference.create({
      data: {
        userId: user.id,
        type: 'DSA_REVISION',
        preferredTime: '07:00',
        timezone: user.timezone,
      },
    });
    // Isolate the due set from earlier cases (every step completed), then put two practised
    // problems due today: their ladders started on 21 Sep, so step 1 falls on 24 Sep.
    await prisma.dsaProblem.updateMany({
      where: { userId: user.id },
      data: {
        revisionOutcomes: ['done', 'done', 'done'],
        nextRevisionAt: null,
      },
    });
    const p = await fresh(),
      q = await fresh();
    for (const problem of [p, q]) {
      await recordAttempt(user, input(problem.id), now);
      await prisma.dsaProblem.update({
        where: { id: problem.id },
        data: startLadder('2026-09-21'),
      });
    }
    expect(
      dueQueue({ problems: (await dsaSnapshot(user)).problems }, '2026-09-24')
        .problems,
    ).toHaveLength(2);
    await Promise.all([processNotifications(now), processNotifications(now)]);
    const logs = await prisma.notificationLog.findMany({
      where: { userId: user.id, type: 'DSA_REVISION' },
    });
    expect(logs).toHaveLength(1);
    expect(logs[0].title).toBe('2 DSA problems due for revision today.');
    await processNotifications(new Date('2026-09-25T02:00:00Z'));
    const count = () =>
      prisma.notificationLog.count({
        where: { userId: user.id, type: 'DSA_REVISION' },
      });
    expect(await count()).toBe(1);
    // WI-155 (ADR-038) changed this on purpose: a passed step stays Not completed and due,
    // so it is reminded each day until the owner completes it; nothing marks it missed.
    await processNotifications(new Date('2026-09-25T14:00:00Z'));
    expect(await count()).toBe(2);
    await processNotifications(new Date('2026-09-26T14:00:00Z'));
    expect(await count()).toBe(3);
    expect(
      (await prisma.dsaProblem.findUniqueOrThrow({ where: { id: p.id } }))
        .revisionOutcomes,
    ).toEqual(['', '', '']);
    // Completed by the owner: nothing is due until step 2's day (28 Sep).
    for (const problem of [p, q])
      await setRevisionStep(user, problem.id, 1, true, now);
    await processNotifications(new Date('2026-09-27T14:00:00Z'));
    expect(await count()).toBe(3);
    await prisma.notificationPreference.update({
      where: { userId_type: { userId: user.id, type: 'DSA_REVISION' } },
      data: { enabled: false },
    });
    await processNotifications(new Date('2026-09-28T14:00:00Z'));
    expect(await count()).toBe(3);
    await prisma.notificationPreference.update({
      where: { userId_type: { userId: user.id, type: 'DSA_REVISION' } },
      data: { enabled: true },
    });
    await processNotifications(new Date('2026-09-29T14:00:00Z'));
    expect(await count()).toBe(4);
    await prisma.dsaProblem.updateMany({
      where: { userId: user.id },
      data: {
        revisionOutcomes: ['done', 'done', 'done'],
        nextRevisionAt: null,
      },
    });
    await processNotifications(new Date('2026-09-30T14:00:00Z'));
    expect(await count()).toBe(4);
  });
});
