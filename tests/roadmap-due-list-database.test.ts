import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '../src/generated/prisma/client';
import { createPgAdapter } from '../src/lib/database';
vi.mock('server-only', () => ({}));
const { client } = vi.hoisted(() => ({ client: { value: null as unknown } }));
vi.mock('@/server/db', () => ({ db: () => client.value }));
vi.mock('@/server/memo', () => ({
  memo: (_u: string, _k: string, load: () => unknown) => load(),
  forgetAll: () => undefined,
}));
import { revisionDue } from '../src/features/roadmap/service';
import { localInstant } from '../src/lib/time';

const url = process.env.TEST_DATABASE_URL;
const zone = 'America/Toronto';
const now = localInstant('2026-10-27', '15:00', zone);
// WI-159: the revision deck's page became Quiz me in the Roadmap's Due list. Its source, the
// items due and their kept cards, is checked here, with the roadmap's switch.
describe.skipIf(!url)('The Due list (PostgreSQL)', () => {
  const prisma = new PrismaClient({ adapter: createPgAdapter(url!) });
  client.value = prisma;
  let user: { id: string; timezone: string };
  const saved = { ...process.env };
  beforeAll(() => {
    process.env.OPENROUTER_API_KEY = `sk-or-v1-${'c'.repeat(40)}`;
    process.env.OPENROUTER_API_URL = 'http://127.0.0.1:9/api/v1';
    delete process.env.STUDY_AI_ENABLED;
  });
  afterAll(async () => {
    process.env = saved;
    await prisma.$disconnect();
  });
  beforeEach(async () => {
    const id = `deck-${randomUUID()}`;
    user = await prisma.user.create({
      data: { id, email: `${id}@example.com`, name: 'Deck', timezone: zone },
    });
  });
  afterEach(async () => {
    await prisma.user.delete({ where: { id: user.id } });
  });

  it('lists the items due today with their kept cards, only on a roadmap that revises', async () => {
    const roadmap = await prisma.roadmap.create({
      data: {
        userId: user.id,
        title: 'System design',
        studyAi: true,
        revisionOn: true,
      },
    });
    const item = (
      title: string,
      due: string | null,
      status: 'DONE' | 'NOT_STARTED' = 'DONE',
    ) =>
      prisma.roadmapItem.create({
        data: {
          userId: user.id,
          roadmapId: roadmap.id,
          section: 'S',
          title,
          status,
          completedAt: status === 'DONE' ? now : null,
          nextRevisionAt: due ? new Date(due) : null,
        },
      });
    const overdue = await item('Rate limiter', '2026-10-25');
    const today = await item('Caching', '2026-10-27');
    await item('Queues', '2026-11-03');
    await item('Sharding', null, 'NOT_STARTED');
    const card = (itemId: string, q: string) =>
      prisma.revisionCard.create({
        data: {
          userId: user.id,
          roadmapItemId: itemId,
          question: q,
          points: ['one point', 'two points', 'three points'],
        },
      });
    await card(today.id, 'Where does a read-through cache sit?');
    await card(overdue.id, 'How would you limit each user?');
    await card(overdue.id, 'What happens at the window edge?');
    const due = await revisionDue(user, now);
    expect(due.map((i) => [i.title, i._count.revisionCards])).toEqual([
      ['Rate limiter', 2],
      ['Caching', 1],
    ]);
    // What Quiz me hands Rumi comes with the row: its scope and references.
    expect(due[0]).toMatchObject({
      roadmap: { studyAi: true, revisionOn: true },
      scope: null,
      references: null,
    });
    // Off, nothing on the roadmap is due anywhere (ADR-040).
    await prisma.roadmap.update({
      where: { id: roadmap.id },
      data: { revisionOn: false },
    });
    expect(await revisionDue(user, now)).toEqual([]);
  });
});
