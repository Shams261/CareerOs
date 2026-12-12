import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { ResponseCookies } from 'next/dist/compiled/@edge-runtime/cookies';
import { PrismaClient } from '../src/generated/prisma/client';
import { createPgAdapter } from '../src/lib/database';

/**
 * WI-166, the security audit's Low findings the owner chose (`output/review-10/sec/`):
 * SEC-2 inherited names as error codes, SEC-3 the one-use cookies deleted with their own path,
 * SEC-4 `restore-session` gone, SEC-5 a NUL byte answered in words and never sent as an id.
 */
vi.mock('server-only', () => ({}));
const { client, jar, user, calls } = vi.hoisted(() => ({
  client: { value: null as unknown },
  jar: {
    get: (() => undefined) as (name: string) => { value: string } | undefined,
    set: [] as unknown[][],
    delete: [] as unknown[][],
  },
  user: {
    id: `sec166-${Math.random().toString(36).slice(2)}`,
    email: 'sec166@example.com',
    timezone: 'America/Toronto',
    practiceOn: true,
    jobsOn: true,
  },
  calls: {
    applicationPage: [] as unknown[],
    applicationDetail: [] as unknown[],
    focusBlock: [] as unknown[],
    conversation: [] as unknown[],
    problemPage: [] as unknown[],
    problemName: [] as unknown[],
    lessonPage: [] as unknown[],
    keepCard: [] as unknown[],
  },
}));
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => jar.get(name),
    set: (...args: unknown[]) => jar.set.push(args),
    delete: (...args: unknown[]) => jar.delete.push(args),
  }),
  headers: async () => new Headers({ 'x-forwarded-for': '203.0.113.7' }),
}));
vi.mock('next/cache', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/cache')>()),
  revalidatePath: () => undefined,
}));
vi.mock('@/server/db', () => ({
  owner: async () => user,
  db: () => {
    if (!client.value) throw new Error('No test database.');
    return client.value;
  },
}));
const KEY = Buffer.alloc(32, 7).toString('base64');
vi.mock('@/lib/env', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/lib/env')>()),
  authConfig: () => ({
    baseUrl: 'http://localhost:3000',
    authSecret: KEY,
    secureCookies: false,
    authUrl: 'https://accounts.example.test/auth',
    clientId: 'client',
    redirectUri: 'http://localhost:3000/api/auth/callback',
  }),
  env: () => ({ OWNER_EMAIL: 'sec166@example.com' }),
}));
vi.mock('@/features/calendar/service', async (importOriginal) => {
  const real =
    await importOriginal<typeof import('../src/features/calendar/service')>();
  return {
    ...real,
    defaultDeps: () => ({
      config: {
        redirectUri: 'http://localhost:3000/api/calendar/oauth/callback',
      },
    }),
    beginOAuth: () => ({
      url: 'https://accounts.example.test/calendar',
      cookie: 'sealed',
    }),
    completeOAuth: async () => {
      throw new real.CalendarError('state_mismatch');
    },
  };
});
vi.mock('@/features/calendar/background', () => ({
  syncSoon: () => undefined,
}));
vi.mock('@/features/areas/gate', () => ({
  areaGate: async () => ({ off: null, user }),
  areaOffTitle: (area: string) => ({ title: area }),
}));
vi.mock('@/features/jobs/page-data', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/features/jobs/page-data')>()),
  applicationPage: async (_u: unknown, id: string) => {
    calls.applicationPage.push(id);
    return null;
  },
}));
vi.mock('@/features/jobs/service', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/features/jobs/service')>()),
  applicationDetail: async (_u: unknown, id: string) => {
    calls.applicationDetail.push(id);
    return null;
  },
}));
vi.mock('@/features/execution/page-data', async (importOriginal) => ({
  ...(await importOriginal<
    typeof import('../src/features/execution/page-data')
  >()),
  runningSession: async () => null,
  focusBlock: async (_u: unknown, id: string) => {
    calls.focusBlock.push(id);
    return null;
  },
}));
vi.mock('@/features/dsa/page-data', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/features/dsa/page-data')>()),
  problemPage: async (_u: unknown, id: string, from?: string) => {
    calls.problemPage.push([id, from]);
    return null;
  },
  problemName: async (_u: unknown, id: string) => {
    calls.problemName.push(id);
    return null;
  },
  lessonPage: async (_u: unknown, id: string) => {
    calls.lessonPage.push(id);
    return null;
  },
}));
vi.mock('@/features/ai/service', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/features/ai/service')>()),
  aiState: async () => ({
    configured: true,
    blocked: null,
    spent: 0,
    limit: null,
    resetDay: '2027-01-01',
  }),
  keepCard: async (_u: unknown, raw: unknown) => {
    calls.keepCard.push(raw);
    return { created: true };
  },
}));
vi.mock('@/features/agent/service', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/features/agent/service')>()),
  conversations: async () => [],
  conversation: async (_u: unknown, id: string) => {
    calls.conversation.push(id);
    return null;
  },
}));
vi.mock('@/features/agent/memory-service', async (importOriginal) => ({
  ...(await importOriginal<
    typeof import('../src/features/agent/memory-service')
  >()),
  agentSetting: async () => ({
    voiceConsentAt: null,
    voiceLang: null,
    speakReplies: false,
  }),
}));

import { authErrorMessage, authErrorMessages } from '../src/features/auth/oidc';
import {
  calendarErrorMessage,
  errorMessages,
} from '../src/features/calendar/errors';
import {
  LOGIN_COOKIE,
  LOGIN_COOKIE_PATH,
} from '../src/features/auth/constants';
import {
  OAUTH_COOKIE,
  OAUTH_COOKIE_PATH,
} from '../src/features/calendar/domain';
import { signInAction } from '../src/features/auth/actions';
import {
  categoriesAction,
  connectCalendarAction,
} from '../src/features/calendar/actions';
import { GET as loginCallback } from '../src/app/api/auth/callback/route';
import { GET as calendarCallback } from '../src/app/api/calendar/oauth/callback/route';
import { knowsUndo, restore } from '../src/features/undo/service';
import { addressId, withoutNul } from '../src/lib/validation';
import { isNulRefusal, NUL_WORDS } from '../src/lib/action-error';
import { failure, SAVE_FAILED } from '../src/server/action';
import { keepCardAction } from '../src/features/ai/actions';
import { addNoteAction } from '../src/features/notes/actions';
import Application, {
  generateMetadata as applicationTitle,
} from '../src/app/jobs/[id]/page';
import FocusPage from '../src/app/focus/page';
import Rumi from '../src/app/rumi/page';
import Problem, {
  generateMetadata as problemTitle,
} from '../src/app/dsa/[id]/page';
import Lesson from '../src/app/dsa/learn/[id]/page';

const INHERITED = ['constructor', '__proto__', 'toString', 'valueOf'];
const NUL = '\u0000';
const idle = { message: '' };
/** Next's notFound() and redirect() throw an error whose digest names them. */
const digestOf = async (work: Promise<unknown>) => {
  try {
    await work;
  } catch (error) {
    return String((error as { digest?: unknown }).digest ?? error);
  }
  return 'returned';
};

describe('SEC-2: an inherited name is not an error code', () => {
  it('the sign-in page reads only its own codes', () => {
    for (const code of INHERITED) {
      const words = authErrorMessage(code);
      expect(typeof words).toBe('string');
      expect(words).toBe(authErrorMessages.exchange_failed);
    }
    expect(authErrorMessage('state_expired')).toBe(
      authErrorMessages.state_expired,
    );
    expect(authErrorMessage('')).toBe(authErrorMessages.exchange_failed);
    const page = readFileSync('src/app/login/page.tsx', 'utf8');
    expect(page).toMatch(/authErrorMessage\(/);
    expect(page).not.toMatch(/authErrorMessages\[/);
  });

  it("the calendar's notice and last sync error read only their own codes", () => {
    for (const code of INHERITED) {
      expect(calendarErrorMessage(code, 'exchange_failed')).toBe(
        errorMessages.exchange_failed,
      );
      expect(calendarErrorMessage(code, 'unexpected')).toBe(
        errorMessages.unexpected,
      );
    }
    expect(calendarErrorMessage(undefined, 'unexpected')).toBe(
      errorMessages.unexpected,
    );
    expect(calendarErrorMessage('busy', 'unexpected')).toBe(errorMessages.busy);
    const panel = readFileSync('src/features/calendar/panel.tsx', 'utf8');
    expect(panel).not.toMatch(/errorMessages\[/);
  });
});

describe('SEC-3: a one-use cookie is deleted with the path it was set with', () => {
  it('the sign-in state cookie', async () => {
    jar.set.length = 0;
    jar.delete.length = 0;
    expect(await digestOf(signInAction(new FormData()))).toMatch(
      /NEXT_REDIRECT/,
    );
    const [name, , options] = jar.set[0] as [string, string, { path: string }];
    expect(name).toBe(LOGIN_COOKIE);
    expect(options.path).toBe(LOGIN_COOKIE_PATH);
    const response = await loginCallback(
      new Request('http://localhost:3000/api/auth/callback?error=denied'),
    );
    expect(response.status).toBe(303);
    expect(response.headers.get('location')).toBe(
      'http://localhost:3000/login?error=access_denied',
    );
    expect(jar.delete).toEqual([
      [{ name: LOGIN_COOKIE, path: LOGIN_COOKIE_PATH }],
    ]);
  });

  it('the Calendar OAuth cookie', async () => {
    jar.set.length = 0;
    jar.delete.length = 0;
    expect(await digestOf(connectCalendarAction())).toMatch(/NEXT_REDIRECT/);
    const [name, , options] = jar.set[0] as [string, string, { path: string }];
    expect(name).toBe(OAUTH_COOKIE);
    expect(options.path).toBe(OAUTH_COOKIE_PATH);
    const response = await calendarCallback(
      new Request(
        'http://localhost:3000/api/calendar/oauth/callback?code=c&state=s',
      ),
    );
    expect(response.headers.get('location')).toBe(
      'http://localhost:3000/settings?google=error&reason=state_mismatch#calendar',
    );
    expect(jar.delete).toEqual([
      [{ name: OAUTH_COOKIE, path: OAUTH_COOKIE_PATH }],
    ]);
  });

  it("Next's cookie store writes that path into the expiring Set-Cookie", () => {
    for (const [name, path] of [
      [LOGIN_COOKIE, LOGIN_COOKIE_PATH],
      [OAUTH_COOKIE, OAUTH_COOKIE_PATH],
    ]) {
      const headers = new Headers();
      new ResponseCookies(headers).delete({ name, path });
      const line = headers.get('set-cookie') ?? '';
      expect(line).toContain(`${name}=;`);
      expect(line).toContain(`Path=${path}`);
      expect(line).toMatch(/Expires=Thu, 01 Jan 1970/);
    }
  });
});

describe('SEC-4: restore-session is no longer an undo kind', () => {
  it('refuses it in words and writes nothing', async () => {
    expect(knowsUndo('restore-session')).toBe(false);
    expect(knowsUndo('restore-block')).toBe(true);
    await expect(
      restore(user, 'restore-session', {
        category: 'DSA',
        startedAt: '2026-12-01T10:00:00.000Z',
        endedAt: '2026-12-31T10:00:00.000Z',
      }),
    ).rejects.toThrow('Nothing to undo.');
    expect(readFileSync('src/features/undo/service.ts', 'utf8')).not.toMatch(
      /case 'restore-session'/,
    );
  });
});

describe('SEC-5: a NUL byte or a malformed field is answered in words', () => {
  it('an address value that cannot be an id is treated as missing', () => {
    expect(addressId('cmxcgo18800e5zn8oj8lad8ym')).toBe(
      'cmxcgo18800e5zn8oj8lad8ym',
    );
    expect(addressId('seed-job_1')).toBe('seed-job_1');
    for (const bad of [
      NUL,
      `cm1${NUL}`,
      '',
      'a b',
      '../x',
      'x'.repeat(129),
      ['a', 'b'],
      undefined,
      null,
      7,
    ])
      expect(addressId(bad)).toBeUndefined();
    expect(withoutNul(`two${NUL} sum${NUL}`)).toBe('two sum');
  });

  it('the database refusing a NUL byte reads as words, other errors still carry a reference', () => {
    const wrapped = Object.assign(new Error('Database error.'), {
      code: 'P2039',
      meta: {
        driverAdapterError: Object.assign(new Error('x'), {
          cause: { originalCode: '22021', kind: 'postgres' },
        }),
      },
    });
    const raw = Object.assign(new Error('invalid byte sequence'), {
      code: '22021',
    });
    expect(isNulRefusal(wrapped)).toBe(true);
    expect(isNulRefusal(raw)).toBe(true);
    expect(isNulRefusal(new Error('x'))).toBe(false);
    expect(isNulRefusal(Object.assign(new Error('x'), { code: 'P2002' }))).toBe(
      false,
    );
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(failure(wrapped, 'test')).toBe(NUL_WORDS);
    expect(
      failure(Object.assign(new Error('x'), { code: 'P2002' }), 'test'),
    ).toMatch(new RegExp(`^${SAVE_FAILED} Reference \\w+\\.$`));
    quiet.mockRestore();
  });

  it('keeping a card whose points are not JSON is refused in words, before it is read', async () => {
    calls.keepCard.length = 0;
    const form = new FormData();
    form.set('itemId', 'i1');
    form.set('question', 'Why?');
    form.set('points', 'not json');
    const result = await keepCardAction(idle, form);
    expect(result.ok).toBeFalsy();
    expect(result.message).toBe(
      "This card's points could not be read. Reload the page and try again.",
    );
    expect(calls.keepCard).toEqual([]);
    form.set('points', '["one"]');
    expect((await keepCardAction(idle, form)).message).toBe('Kept as a card.');
    expect(calls.keepCard).toMatchObject([{ points: ['one'] }]);
  });

  it('/jobs/<NUL> is not found and reads nothing', async () => {
    calls.applicationPage.length = 0;
    calls.applicationDetail.length = 0;
    const params = Promise.resolve({ id: NUL });
    expect(
      await digestOf(
        Application({ params, searchParams: Promise.resolve({}) }),
      ),
    ).toMatch(/404/);
    expect(await digestOf(applicationTitle({ params }))).toMatch(/404/);
    expect(calls.applicationPage).toEqual([]);
    expect(calls.applicationDetail).toEqual([]);
    // A real id still reaches the loader (which here finds nothing).
    await digestOf(
      Application({
        params: Promise.resolve({ id: 'cm1' }),
        searchParams: Promise.resolve({}),
      }),
    );
    expect(calls.applicationPage).toEqual(['cm1']);
  });

  it('/focus?block=<NUL> opens Home, as for no block, and reads no block', async () => {
    calls.focusBlock.length = 0;
    expect(
      await digestOf(
        FocusPage({ searchParams: Promise.resolve({ block: NUL }) }),
      ),
    ).toMatch(/NEXT_REDIRECT;replace;\/today;/);
    expect(calls.focusBlock).toEqual([]);
    await digestOf(
      FocusPage({ searchParams: Promise.resolve({ block: 'b1' }) }),
    );
    expect(calls.focusBlock).toEqual(['b1']);
  });

  it('/rumi?c=<NUL> is the chat with no conversation open, and reads none', async () => {
    calls.conversation.length = 0;
    const page = await Rumi({ searchParams: Promise.resolve({ c: NUL }) });
    expect(page).toBeTruthy();
    expect(calls.conversation).toEqual([]);
    await Rumi({ searchParams: Promise.resolve({ c: 'cm1' }) });
    expect(calls.conversation).toEqual(['cm1']);
  });

  it('a problem and a lesson with a NUL id are not found; a NUL ?from= or ?block= is not given', async () => {
    calls.problemPage.length = 0;
    calls.problemName.length = 0;
    calls.lessonPage.length = 0;
    const nul = Promise.resolve({ id: NUL });
    expect(
      await digestOf(
        Problem({ params: nul, searchParams: Promise.resolve({}) }),
      ),
    ).toMatch(/404/);
    expect(await digestOf(problemTitle({ params: nul }))).toMatch(/404/);
    expect(
      await digestOf(
        Lesson({ params: nul, searchParams: Promise.resolve({}) }),
      ),
    ).toMatch(/404/);
    expect(calls.problemPage).toEqual([]);
    expect(calls.problemName).toEqual([]);
    expect(calls.lessonPage).toEqual([]);
    await digestOf(
      Problem({
        params: Promise.resolve({ id: 'p1' }),
        searchParams: Promise.resolve({ from: NUL, block: NUL }),
      }),
    );
    expect(calls.problemPage).toEqual([['p1', undefined]]);
  });

  it("/roadmap's Find drops a NUL byte and ?open= takes only an id", () => {
    const page = readFileSync('src/app/roadmap/page.tsx', 'utf8');
    expect(page).toMatch(/const open = addressId\(openAsked\)/);
    expect(page).toMatch(/const q = withoutNul\(/);
    expect(page).toMatch(/q \? findItems\(user, q\)/);
  });
});

const url = process.env.TEST_DATABASE_URL;
describe.skipIf(!url)('SEC-5 against the database', () => {
  const prisma = url
    ? new PrismaClient({ adapter: createPgAdapter(url) })
    : null;
  beforeAll(async () => {
    client.value = prisma;
    await prisma!.user.create({
      data: {
        id: user.id,
        email: `${user.id}@example.com`,
        name: 'WI-166',
        timezone: user.timezone,
      },
    });
  });
  afterAll(async () => {
    await prisma!.user.delete({ where: { id: user.id } });
    await prisma!.$disconnect();
    client.value = null;
  });

  it('a note with a NUL byte is refused in words and nothing is saved', async () => {
    const form = new FormData();
    form.set('body', `call${NUL} Priya`);
    const result = await addNoteAction(idle, form);
    expect(result.ok).toBeFalsy();
    expect(result.message).toBe(NUL_WORDS);
    expect(await prisma!.quickNote.count({ where: { userId: user.id } })).toBe(
      0,
    );
    form.set('body', 'call Priya');
    expect((await addNoteAction(idle, form)).ok).toBe(true);
  });

  it('saving the synced categories with no Calendar connected says so', async () => {
    const form = new FormData();
    form.append('category', 'DSA');
    const result = await categoriesAction(idle, form);
    expect(result.ok).toBeFalsy();
    expect(result.message).toBe(errorMessages.not_connected);
    expect(
      await prisma!.calendarConnection.count({ where: { userId: user.id } }),
    ).toBe(0);
  });
});
