import { NextRequest, NextResponse } from 'next/server';
import { LANDING_HEADER } from '@/server/landing';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { env } from '@/lib/env';
import { SESSION_COOKIE, resolveSession } from '@/server/session';
import { contentSecurityPolicy } from '@/server/security';
import { clientIp, rateLimit } from '@/server/rate-limit';

function equal(a: string, b: string) {
  const aa = Buffer.from(a),
    bb = Buffer.from(b);
  return aa.length === bb.length && timingSafeEqual(aa, bb);
}
/** Reachable without a session; each validates its own credentials or serves no personal data. */
const PUBLIC = [
  // WI-172: the landing page, for anyone; it sends the signed-in owner to Home.
  /^\/$/,
  /^\/og\.png$/,
  /^\/login$/,
  /^\/privacy$/,
  /^\/api\/auth\/callback$/,
  /^\/api\/health$/,
  /^\/api\/calendar\/webhook$/,
  /^\/manifest\.webmanifest$/,
  /^\/sw\.js$/,
  /^\/icons\/[\w.-]+$/,
  // WI-112: the fixed pictures a push may show; art only, the same for everyone.
  /^\/notify\/[a-z-]+\.jpg$/,
  // WI-115: Rumi's poses are art too, the same for everyone; public so browsers can cache them.
  /^\/mascot\/[a-z-]+\.webp$/,
  /^\/apple-touch-icon\.png$/,
  /^\/favicon\.ico$/,
  // A private app: crawlers are told to stay out (WI-057).
  /^\/robots\.txt$/,
];
const CRON = ['/api/notifications/process', '/api/calendar/sync'];
const RATE = {
  '/api/auth/callback': 30,
  '/login': 60,
  '/api/calendar/webhook': 300,
  // WI-145: public and a few database reads per call; generous, so Render's own check and an
  // uptime monitor never come near it, but a flood stops before it reaches the database.
  '/api/health': 120,
} as Record<string, number>;

const formTargets = () => {
  const targets = new Set(['https://accounts.google.com']);
  for (const v of [process.env.GOOGLE_OAUTH_AUTH_URL])
    if (v) targets.add(new URL(v).origin);
  return [...targets];
};

export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  // WI-166 (the final audit's SEC-5): a NUL byte in the address reaches no page, route or
  // database read; PostgreSQL refuses it in text, which used to show the error page.
  if (/%00/.test(request.nextUrl.href) || request.nextUrl.href.includes('\0'))
    return new NextResponse('Not found', { status: 404 });
  if (CRON.includes(path)) {
    if (
      equal(
        request.headers.get('authorization') ?? '',
        `Bearer ${env().CRON_SECRET}`,
      )
    )
      return NextResponse.next();
    return new NextResponse('Unauthorized', { status: 401 });
  }
  if (
    RATE[path] &&
    !rateLimit(`${path}:${clientIp(request.headers)}`, RATE[path])
  )
    return new NextResponse('Too many requests', {
      status: 429,
      headers: { 'Retry-After': '60' },
    });
  const isPublic = PUBLIC.some((p) => p.test(path));
  // How long the session check took (WI-061), as a Server-Timing entry: a number, no data.
  let authMs = 0;
  if (!isPublic) {
    const started = performance.now();
    const session = await resolveSession(
      request.cookies.get(SESSION_COOKIE)?.value,
    );
    authMs = performance.now() - started;
    if (!session) {
      if (path.startsWith('/api/'))
        return NextResponse.json(
          { error: 'unauthorized' },
          { status: 401, headers: { 'Cache-Control': 'no-store' } },
        );
      const login = new URL('/login', request.url);
      if (path !== '/')
        login.searchParams.set('next', `${path}${request.nextUrl.search}`);
      return NextResponse.redirect(login);
    }
  }
  // Per-request nonce: Next.js reads it from the request CSP header and applies it to its scripts.
  const nonce = randomBytes(16).toString('base64');
  const csp = contentSecurityPolicy(nonce, {
    dev: process.env.NODE_ENV !== 'production',
    https: !!process.env.APP_BASE_URL?.startsWith('https://'),
    formTargets: formTargets(),
  });
  const headers = new Headers(request.headers);
  headers.set('x-nonce', nonce);
  headers.set('Content-Security-Policy', csp);
  // The landing is a page of its own, without the app's shell, signed in too (WI-175); the
  // layout reads this, set here alone (a visitor's own value is replaced).
  headers.delete(LANDING_HEADER);
  if (path === '/') headers.set(LANDING_HEADER, '1');
  const response = NextResponse.next({ request: { headers } });
  response.headers.set('Content-Security-Policy', csp);
  // `/` answers by the session (Sign in, or Open Silsila for the owner): never cached for another.
  if (!isPublic || path === '/') {
    response.headers.set('Cache-Control', 'private, no-store');
  }
  if (!isPublic) {
    response.headers.set('Server-Timing', `auth;dur=${authMs.toFixed(1)}`);
  }
  return response;
}
export const config = {
  matcher: ['/((?!_next/static|_next/image).*)'],
};
