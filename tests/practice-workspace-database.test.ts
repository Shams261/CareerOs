import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '../src/generated/prisma/client';
import { createPgAdapter } from '../src/lib/database';
vi.mock('server-only', () => ({}));
const { client } = vi.hoisted(() => ({ client: { value: null as unknown } }));
vi.mock('@/server/db', () => ({ db: () => client.value }));
import { importBundle } from '../scripts/lib/roadmap-import';
import {
  applyManifest,
  preflight,
  setDsaSurface,
} from '../src/features/dsa/classify';
import { SUPPLEMENTS } from '../src/features/dsa/manifest';
import { copyCurriculum } from '../src/features/curriculum/copy';
import { recordAttempt, saveProblem } from '../src/features/dsa/service';
import { itemDestination, lessonPage } from '../src/features/dsa/page-data';
import { applyItemOp, revisionDue } from '../src/features/roadmap/service';
import { saveBlock } from '../src/features/schedule/editing';
import { blockTargets } from '../src/features/schedule/page-data';
import { forgetAll } from '../src/server/memo';
import { practiceBundle, practiceLink } from './support/practice-bundle';

const url = process.env.TEST_DATABASE_URL;
const supplements = new Set(SUPPLEMENTS.map((s) => s.slug));
const link = practiceLink;
const bundle = practiceBundle;

describe.skipIf(!url)('the Practice workspace on PostgreSQL (WI-147)', () => {
  const prisma = new PrismaClient({ adapter: createPgAdapter(url!) });
  client.value = prisma;
  const user = { id: `pw-${randomUUID()}`, timezone: 'America/Toronto' };
  const other = { id: `pw-${randomUUID()}`, timezone: 'America/Toronto' };
  const fresh = { id: `pw-${randomUUID()}`, timezone: 'America/Toronto' };
  const now = new Date('2026-12-01T15:00:00Z');
  const problemBy = (userId: string, slug: string) =>
    prisma.dsaProblem.findFirstOrThrow({
      where: { userId, problemUrl: link(slug) },
      include: { topic: true },
    });
  const itemBy = (userId: string, slug: string) =>
    prisma.roadmapItem.findFirstOrThrow({ where: { userId, slug } });
  /** A row without the columns the backfill is allowed to fill. */
  const without = <T extends Record<string, unknown>>(row: T, keys: string[]) =>
    Object.fromEntries(Object.entries(row).filter(([k]) => !keys.includes(k)));
  /** Everything the backfill must leave exactly as it was. */
  const userData = async () => ({
    problems: (
      await prisma.dsaProblem.findMany({
        where: { userId: user.id },
        orderBy: { id: 'asc' },
      })
    ).map((p) =>
      without(p, [
        'phase',
        'techniques',
        'curriculumOrder',
        'topicId',
        'updatedAt',
      ]),
    ),
    attempts: await prisma.dsaAttempt.findMany({
      where: { userId: user.id },
      orderBy: { id: 'asc' },
    }),
    items: (
      await prisma.roadmapItem.findMany({
        where: { userId: user.id, NOT: { slug: { in: [...supplements] } } },
        orderBy: { id: 'asc' },
      })
    ).map((i) => without(i, ['practiceRole', 'dsaTopicId', 'updatedAt'])),
    roadmaps: (
      await prisma.roadmap.findMany({
        where: { userId: user.id },
        orderBy: { id: 'asc' },
      })
    ).map((r) => without(r, ['key', 'surface', 'updatedAt'])),
    blocks: await prisma.timeBlock.findMany({
      where: { dailyPlan: { userId: user.id } },
      orderBy: { id: 'asc' },
    }),
  });
  const dsa = () =>
    prisma.roadmap.findFirstOrThrow({
      where: { userId: user.id, title: { startsWith: 'DSA patterns' } },
    });

  beforeAll(async () => {
    for (const u of [user, other, fresh])
      await prisma.user.create({
        data: { id: u.id, email: `${u.id}@example.com`, name: 'Test' },
      });
    // A legacy workspace: the curriculum as it was imported before the manifest existed.
    await importBundle(prisma, bundle, { userId: user.id, manifest: false });
  }, 120_000);
  afterAll(async () => {
    for (const u of [user, other, fresh]) {
      await prisma.dsaProblem.deleteMany({ where: { userId: u.id } });
      await prisma.user.delete({ where: { id: u.id } });
    }
    await prisma.$disconnect();
  });

  it('preflights a legacy workspace read-only: 219 verified, 47 lessons, no blocker', async () => {
    const before = await userData();
    const pre = await preflight(prisma, user.id);
    expect(pre.problems.baseline).toMatchObject({
      matched: 219,
      ESSENTIALS: 133,
      VARIATIONS: 44,
      ADVANCED: 42,
    });
    expect(pre.problems.rows.every((r) => r.action === 'classify')).toBe(true);
    expect(pre.roadmap).toMatchObject({ key: null, surface: 'ROADMAP' });
    expect(pre.items?.rows).toHaveLength(47 + 219);
    expect(pre.items?.unknown).toEqual([]);
    expect(pre.supplementsMissing).toHaveLength(4);
    expect(pre.blockers).toEqual([]);
    // The legacy grouping the manifest corrects (Intervals, Expand Around Center).
    expect(pre.problems.patternChanges).toBeGreaterThan(0);
    expect(await userData()).toEqual(before);
  });

  it('backfills once and changes nothing the second time, keeping every user record', async () => {
    // What the owner had before: a Solid problem with three missed revisions, a hidden
    // problem, a custom problem, a completed lesson with a note, a block already planned.
    const solid = await problemBy(user.id, 'two-sum');
    await recordAttempt(
      user,
      {
        problemId: solid.id,
        requestId: randomUUID(),
        confidenceAfter: 'GREEN',
        solvedIndependently: 'YES',
        durationMinutes: 20,
      },
      new Date('2026-10-20T15:00:00Z'),
    );
    await prisma.dsaProblem.update({
      where: { id: solid.id },
      data: {
        revisionOutcomes: ['missed', 'missed', 'missed'],
        revisionStage: 3,
        nextRevisionAt: null,
        notes: 'LeetCode 1 · my own note',
      },
    });
    const hidden = await problemBy(user.id, 'valid-anagram');
    await prisma.dsaProblem.update({
      where: { id: hidden.id },
      data: { hiddenAt: now },
    });
    const custom = await saveProblem(user, {
      title: 'My own graph puzzle',
      platform: 'A book',
      problemUrl: '',
      difficulty: 'MEDIUM',
      topicId: solid.topicId,
    });
    const lesson = await itemBy(user.id, 'pattern-two-pointers');
    await applyItemOp(user, { id: lesson.id, op: 'done' }, now);
    await prisma.roadmapItem.update({
      where: { id: lesson.id },
      data: { notes: 'my lesson note' },
    });
    await saveBlock(
      user,
      {
        title: 'DSA practice',
        category: 'DSA',
        priority: 2,
        day: '2026-12-02',
        endDay: '2026-12-02',
        startLocal: '09:00',
        endLocal: '10:00',
      },
      false,
    );
    const attemptsBefore = await prisma.dsaAttempt.count({
      where: { userId: user.id },
    });
    const before = await userData();

    const first = await prisma.$transaction(
      (tx) => applyManifest(tx, user.id),
      {
        timeout: 120_000,
      },
    );
    expect(first).toMatchObject({
      problemsClassified: 219,
      roadmapKeyed: true,
      itemsMarked: 47 + 219,
      supplementsAdded: 4,
    });
    expect(await userData()).toEqual(before);
    const counts = await prisma.dsaProblem.groupBy({
      by: ['phase'],
      where: { userId: user.id },
      _count: true,
    });
    expect(
      Object.fromEntries(counts.map((c) => [c.phase ?? 'none', c._count])),
    ).toEqual({ ESSENTIALS: 133, VARIATIONS: 44, ADVANCED: 42, none: 1 });
    // Ids are stable, the custom problem is untouched, the hidden one stays hidden.
    expect((await problemBy(user.id, 'two-sum')).id).toBe(solid.id);
    expect(
      await prisma.dsaProblem.findUniqueOrThrow({ where: { id: custom.id } }),
    ).toMatchObject({ phase: null, techniques: [], curriculumOrder: null });
    expect(await problemBy(user.id, 'valid-anagram')).toMatchObject({
      phase: 'ESSENTIALS',
      hiddenAt: now,
    });
    // The corrected taxonomy, without renaming a shared topic.
    expect((await problemBy(user.id, 'merge-intervals')).topic.name).toBe(
      'Intervals',
    );
    expect(
      await problemBy(user.id, 'longest-palindromic-substring'),
    ).toMatchObject({ topic: { name: 'Expand Around Center' } });
    expect(await problemBy(user.id, 'linked-list-cycle')).toMatchObject({
      topic: { name: 'Linked List' },
      techniques: ['Fast/Slow Pointers'],
    });
    expect(
      await prisma.dsaTopic.count({ where: { name: 'Trees & BST' } }),
    ).toBe(0);
    // A completed lesson is a lesson: no coding attempt was created for it.
    expect(await prisma.dsaAttempt.count({ where: { userId: user.id } })).toBe(
      attemptsBefore,
    );

    const second = await prisma.$transaction(
      (tx) => applyManifest(tx, user.id),
      { timeout: 120_000 },
    );
    expect(second).toEqual({
      topicsCreated: 0,
      problemsClassified: 0,
      roadmapKeyed: false,
      itemsMarked: 0,
      supplementsAdded: 0,
    });
    expect(await userData()).toEqual(before);
    expect((await preflight(prisma, user.id)).blockers).toEqual([]);
  }, 120_000);

  it('cuts over only when nothing is unresolved, and rolls back by the same switch', async () => {
    // A second row with the same LeetCode identity is flagged, never merged.
    const twin = await prisma.dsaProblem.create({
      data: {
        userId: user.id,
        title: 'Two Sum (again)',
        platform: 'LeetCode',
        problemUrl: 'http://leetcode.com/problems/two-sum',
        difficulty: 'EASY',
        topicId: (await problemBy(user.id, 'two-sum')).topicId,
      },
    });
    await expect(
      prisma.$transaction((tx) => setDsaSurface(tx, user.id, 'PRACTICE')),
    ).rejects.toThrow('Cutover blocked');
    expect((await dsa()).surface).toBe('ROADMAP');
    await prisma.dsaProblem.delete({ where: { id: twin.id } });

    const before = await userData();
    await prisma.$transaction((tx) => setDsaSurface(tx, user.id, 'PRACTICE'));
    expect((await dsa()).surface).toBe('PRACTICE');
    // Only the DSA curriculum moves; every other roadmap stays where it was.
    expect(
      await prisma.roadmap.count({
        where: { userId: user.id, surface: 'ROADMAP' },
      }),
    ).toBe(1);
    expect(await userData()).toEqual(before);

    forgetAll();
    const lesson = await itemBy(user.id, 'pattern-two-pointers');
    const question = await itemBy(user.id, 'core-two-sum');
    const outside = await itemBy(user.id, 'caching');
    expect(await itemDestination(user, lesson.id)).toBe(
      `/dsa/learn/${lesson.id}`,
    );
    expect(await itemDestination(user, question.id)).toBe(
      `/dsa/${question.dsaProblemId}?from=${question.id}`,
    );
    expect(await itemDestination(user, outside.id)).toContain('/roadmap/');
    // Another owner's item, lesson or bookmark does not exist for this owner.
    expect(await itemDestination(other, lesson.id)).toBeNull();
    expect(await lessonPage(other, lesson.id)).toBeNull();
    expect(await lessonPage(user, question.id)).toBeNull();
    expect(await lessonPage(user, lesson.id)).toMatchObject({ id: lesson.id });

    await prisma.$transaction((tx) => setDsaSurface(tx, user.id, 'ROADMAP'));
    expect(await itemDestination(user, lesson.id)).toContain(
      `/roadmap/${lesson.roadmapId}?section=`,
    );
    expect(await userData()).toEqual(before);
    await prisma.$transaction((tx) => setDsaSurface(tx, user.id, 'PRACTICE'));
  }, 120_000);

  it('a repeat import never recreates the roadmap, reverts a pattern or moves the switch', async () => {
    // Even a renamed DSA roadmap is found by its key, not copied beside itself.
    const roadmap = await dsa();
    await prisma.roadmap.update({
      where: { id: roadmap.id },
      data: { title: 'DSA patterns (mine)' },
    });
    const items = await prisma.roadmapItem.count({
      where: { userId: user.id },
    });
    const report = await importBundle(prisma, bundle, { userId: user.id });
    expect(report.roadmaps.every((r) => !r.created)).toBe(true);
    expect(report.problems.created).toBe(0);
    expect(await prisma.roadmap.count({ where: { userId: user.id } })).toBe(2);
    expect(await prisma.roadmapItem.count({ where: { userId: user.id } })).toBe(
      items,
    );
    expect(
      await prisma.roadmap.findUniqueOrThrow({ where: { id: roadmap.id } }),
    ).toMatchObject({ key: 'dsa-patterns', surface: 'PRACTICE' });
    expect((await problemBy(user.id, 'merge-intervals')).topic.name).toBe(
      'Intervals',
    );
    expect(
      await prisma.dsaProblem.count({
        where: { userId: user.id, phase: { not: null } },
      }),
    ).toBe(219);
  }, 120_000);

  it('a new workspace starts classified with the curriculum in Practice', async () => {
    await prisma.$transaction((tx) => copyCurriculum(tx, fresh.id, bundle), {
      timeout: 120_000,
    });
    const roadmaps = await prisma.roadmap.findMany({
      where: { userId: fresh.id },
      orderBy: { ordering: 'asc' },
    });
    expect(roadmaps.map((r) => [r.title, r.key, r.surface])).toEqual([
      ['DSA patterns', 'dsa-patterns', 'PRACTICE'],
      ['Backend engineering', null, 'ROADMAP'],
    ]);
    expect(
      await prisma.dsaProblem.count({
        where: { userId: fresh.id, phase: 'ESSENTIALS' },
      }),
    ).toBe(133);
    // Restore after a rollback keeps the owner's switch and copies nothing twice.
    await prisma.$transaction((tx) => setDsaSurface(tx, fresh.id, 'ROADMAP'));
    const second = await prisma.$transaction(
      (tx) => copyCurriculum(tx, fresh.id, bundle),
      { timeout: 120_000 },
    );
    expect(second).toMatchObject({ roadmaps: 0, items: 0, problems: 0 });
    expect(
      (
        await prisma.roadmap.findFirstOrThrow({
          where: { userId: fresh.id, key: 'dsa-patterns' },
        })
      ).surface,
    ).toBe('ROADMAP');
  }, 120_000);

  it('a lesson due today is in the one revision queue and opens in Practice', async () => {
    forgetAll();
    const lesson = await itemBy(user.id, 'pattern-two-pointers');
    await prisma.roadmapItem.update({
      where: { id: lesson.id },
      data: { nextRevisionAt: new Date('2026-12-01') },
    });
    const due = await revisionDue(user, now);
    expect(due.map((i) => i.id)).toContain(lesson.id);
    expect(due.find((i) => i.id === lesson.id)).toMatchObject({
      practiceRole: 'EXPLANATION',
      roadmap: { key: 'dsa-patterns', surface: 'PRACTICE' },
    });
  });

  it('the owner chooses a custom problem’s phase; a name never does', async () => {
    const topicId = (await problemBy(user.id, 'two-sum')).topicId;
    // A baseline title on a non-LeetCode link stays unclassified.
    const lookalike = await saveProblem(user, {
      title: 'Two Sum',
      platform: 'HackerRank',
      problemUrl: 'https://www.hackerrank.com/challenges/two-sum',
      difficulty: 'EASY',
      topicId,
    });
    expect(lookalike.phase).toBeNull();
    await prisma.$transaction((tx) => applyManifest(tx, user.id), {
      timeout: 120_000,
    });
    expect(
      (
        await prisma.dsaProblem.findUniqueOrThrow({
          where: { id: lookalike.id },
        })
      ).phase,
    ).toBeNull();
    const fields = {
      id: lookalike.id,
      title: 'Two Sum',
      platform: 'HackerRank',
      problemUrl: 'https://www.hackerrank.com/challenges/two-sum',
      difficulty: 'EASY',
      topicId,
    };
    expect(
      (await saveProblem(user, { ...fields, phase: 'VARIATIONS' })).phase,
    ).toBe('VARIATIONS');
    // An edit that does not name the phase leaves it; an empty one clears it.
    expect((await saveProblem(user, fields)).phase).toBe('VARIATIONS');
    expect(
      (await saveProblem(user, { ...fields, phase: '' })).phase,
    ).toBeNull();
    await expect(
      saveProblem(user, { ...fields, phase: 'EXPERT' }),
    ).rejects.toThrow();
    // Another owner cannot edit it at all.
    await expect(
      saveProblem(other, { ...fields, phase: 'ADVANCED' }),
    ).rejects.toThrow('Problem not found');
    await prisma.dsaProblem.delete({ where: { id: lookalike.id } });
  }, 120_000);

  it('schedules a problem or a lesson on a block: one target, owned, and old blocks stay valid', async () => {
    const problem = await problemBy(user.id, 'two-sum');
    const lesson = await itemBy(user.id, 'pattern-two-pointers');
    const block = (start: string, end: string, target?: string) => ({
      title: 'Two Sum',
      category: 'DSA',
      priority: 2,
      day: '2026-12-03',
      endDay: '2026-12-03',
      startLocal: start,
      endLocal: end,
      ...(target === undefined ? {} : { target }),
    });
    const forProblem = await saveBlock(
      user,
      block('09:00', '10:00', `problem:${problem.id}`),
      false,
    );
    const forLesson = await saveBlock(
      user,
      block('11:00', '12:00', `lesson:${lesson.id}`),
      false,
    );
    const row = (id: string) =>
      prisma.timeBlock.findUniqueOrThrow({ where: { id } });
    expect(await row(forProblem.id)).toMatchObject({
      dsaProblemId: problem.id,
      roadmapItemId: null,
    });
    expect(await row(forLesson.id)).toMatchObject({
      dsaProblemId: null,
      roadmapItemId: lesson.id,
    });
    // Scheduling writes nothing to the problem or the lesson.
    expect((await problemBy(user.id, 'two-sum')).attemptsCount).toBe(
      problem.attemptsCount,
    );
    // Another owner's problem or lesson is refused, and so is a made-up target.
    await expect(
      saveBlock(other, block('09:00', '10:00', `problem:${problem.id}`), false),
    ).rejects.toThrow('Problem not found');
    await expect(
      saveBlock(other, block('09:00', '10:00', `lesson:${lesson.id}`), false),
    ).rejects.toThrow('Lesson not found');
    await expect(
      saveBlock(user, block('13:00', '14:00', 'round:abc'), false),
    ).rejects.toThrow();
    expect(
      await prisma.timeBlock.count({
        where: { dailyPlan: { userId: other.id } },
      }),
    ).toBe(0);
    // The database holds the one-target rule too.
    await expect(
      prisma.timeBlock.update({
        where: { id: forProblem.id },
        data: { roadmapItemId: lesson.id },
      }),
    ).rejects.toThrow();
    // An edit that does not name the target keeps it; an empty one clears it.
    const stored = await row(forProblem.id);
    await saveBlock(
      user,
      { ...block('09:30', '10:30'), id: stored.id },
      false,
      stored.updatedAt.toISOString(),
    );
    expect((await row(forProblem.id)).dsaProblemId).toBe(problem.id);
    const again = await row(forProblem.id);
    await saveBlock(
      user,
      { ...block('09:30', '10:30', ''), id: again.id },
      false,
      again.updatedAt.toISOString(),
    );
    expect(await row(forProblem.id)).toMatchObject({
      dsaProblemId: null,
      roadmapItemId: null,
    });
    // The block planned before this change has no target and is still a block.
    const old = await prisma.timeBlock.findFirstOrThrow({
      where: { dailyPlan: { userId: user.id }, title: 'DSA practice' },
    });
    expect(old).toMatchObject({ dsaProblemId: null, roadmapItemId: null });
    // Targets are read under the owner's id: another owner sees none of them.
    const blocks = await prisma.timeBlock.findMany({
      where: { dailyPlan: { userId: user.id } },
    });
    expect(Object.keys(await blockTargets(user, blocks))).toEqual([
      forLesson.id,
    ]);
    expect(await blockTargets(user, blocks)).toMatchObject({
      [forLesson.id]: { href: `/dsa/learn/${lesson.id}` },
    });
    expect(await blockTargets(other, blocks)).toEqual({});
    // Deleting the problem later only forgets the target; the block and its time stay.
    const temp = await saveProblem(user, {
      title: 'Temporary',
      platform: '',
      problemUrl: '',
      difficulty: 'EASY',
      topicId: problem.topicId,
    });
    const tempBlock = await saveBlock(
      user,
      block('15:00', '16:00', `problem:${temp.id}`),
      false,
    );
    await prisma.dsaProblem.delete({ where: { id: temp.id } });
    expect(await row(tempBlock.id)).toMatchObject({
      dsaProblemId: null,
      title: 'Two Sum',
    });
  }, 120_000);
});
