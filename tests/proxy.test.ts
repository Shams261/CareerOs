import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
const { session } = vi.hoisted(() => ({ session: { value: null as unknown } }));
vi.mock('@/server/session', () => ({
  SESSION_COOKIE: 'careeros_session',
  resolveSession: async () => session.value,
}));
const url = process.env.TEST_DATABASE_URL;
describe('proxy access control', () => {
  it('serves robots.txt to anyone and keeps the Rumi stream private (WI-057)', async () => {
    Object.assign(process.env, {
      CRON_SECRET: 's'.repeat(40),
      OWNER_EMAIL: 'o@example.com',
      DATABASE_URL: url ?? 'postgresql://x@localhost/x',
    });
    const { proxy } = await import('../src/proxy');
    const { NextRequest } = await import('next/server');
    session.value = null;
    const req = (path: string) =>
      new NextRequest(`https://careeros.example.com${path}`);
    expect((await proxy(req('/robots.txt'))).status).toBe(200);
    expect((await proxy(req('/api/rumi/ask'))).status).toBe(401);
  });
  it('guards cron, private pages and APIs; leaves validated public endpoints open; sets CSP', async () => {
    Object.assign(process.env, {
      CRON_SECRET: 's'.repeat(40),
      OWNER_EMAIL: 'o@example.com',
      DATABASE_URL: url ?? 'postgresql://x@localhost/x',
    });
    const { proxy } = await import('../src/proxy');
    const { NextRequest } = await import('next/server');
    const req = (path: string, headers: Record<string, string> = {}) =>
      new NextRequest(`https://careeros.example.com${path}`, { headers });
    session.value = null;
    expect((await proxy(req('/api/notifications/process'))).status).toBe(401);
    expect(
      (
        await proxy(
          req('/api/calendar/sync', {
            authorization: `Bearer ${'x'.repeat(40)}`,
          }),
        )
      ).status,
    ).toBe(401);
    expect(
      (
        await proxy(
          req('/api/notifications/process', {
            authorization: `Bearer ${'s'.repeat(40)}`,
          }),
        )
      ).status,
    ).toBe(200);
    const page = await proxy(req('/jobs/abc?tab=1'));
    expect(page.status).toBe(307);
    expect(page.headers.get('location')).toBe(
      'https://careeros.example.com/login?next=%2Fjobs%2Fabc%3Ftab%3D1',
    );
    const api = await proxy(req('/api/export'));
    expect(api.status).toBe(401);
    expect(await api.json()).toEqual({ error: 'unauthorized' });
    // R3: the service worker's opened stamp is a private API like any other.
    expect((await proxy(req('/api/notifications/opened'))).status).toBe(401);
    // WI-172: the landing page and its picture are for anyone; private pages still go to login.
    const landing = await proxy(req('/'));
    expect(landing.status).toBe(200);
    // It answers by the session, so no cache may keep it for another visitor.
    expect(landing.headers.get('cache-control')).toBe('private, no-store');
    // WI-175: the proxy alone marks the landing for the layout (drawn without the app's shell);
    // a visitor's own mark on another page is dropped.
    expect(landing.headers.get('x-middleware-request-x-silsila-landing')).toBe(
      '1',
    );
    const forged = await proxy(
      new NextRequest('https://careeros.example.com/login', {
        headers: { 'x-silsila-landing': '1' },
      }),
    );
    expect(
      forged.headers.get('x-middleware-request-x-silsila-landing'),
    ).toBeNull();
    for (const open of [
      '/',
      '/og.png',
      '/login',
      '/privacy',
      '/api/health',
      '/api/auth/callback',
      '/api/calendar/webhook',
      '/manifest.webmanifest',
      '/sw.js',
      '/icons/icon-192.png',
      // WI-112 and WI-115: shared art, never private, so it can be cached.
      '/notify/calm-focus.jpg',
      '/mascot/hello.webp',
    ])
      expect((await proxy(req(open))).status, open).toBe(200);
    // Only the art's own shapes: anything else under those folders stays signed-in.
    for (const closed of [
      '/today',
      '/og.png/x',
      '/mascot/../today',
      '/mascot/x.png',
      '/notify/a.webp',
    ])
      expect((await proxy(req(closed))).status, closed).not.toBe(200);
    for (const open of ['/mascot/hello.webp', '/notify/calm-focus.jpg'])
      expect(
        (await proxy(req(open))).headers.get('cache-control'),
        open,
      ).toBeNull();
    session.value = { user: { id: 'u' } };
    const ok = await proxy(req('/today'));
    expect(ok.status).toBe(200);
    expect(ok.headers.get('content-security-policy')).toMatch(
      /script-src 'self' 'nonce-[A-Za-z0-9+/=]+' 'strict-dynamic'/,
    );
    expect(ok.headers.get('cache-control')).toBe('private, no-store');
  });
  it('limits the public health check per address, never another one (WI-145)', async () => {
    Object.assign(process.env, {
      CRON_SECRET: 's'.repeat(40),
      OWNER_EMAIL: 'o@example.com',
      DATABASE_URL: url ?? 'postgresql://x@localhost/x',
    });
    const { proxy } = await import('../src/proxy');
    const { NextRequest } = await import('next/server');
    const req = (ip: string) =>
      new NextRequest('https://careeros.example.com/api/health', {
        headers: { 'x-forwarded-for': ip },
      });
    for (let i = 0; i < 120; i++)
      expect((await proxy(req('203.0.113.9'))).status).toBe(200);
    const refused = await proxy(req('203.0.113.9'));
    expect(refused.status).toBe(429);
    expect(refused.headers.get('retry-after')).toBe('60');
    expect((await proxy(req('203.0.113.10'))).status).toBe(200);
  });
});
