import { cookies } from 'next/headers';
import { owner } from '@/server/db';
import {
  CalendarError,
  completeOAuth,
  defaultDeps,
} from '@/features/calendar/service';
import { syncSoon } from '@/features/calendar/background';
import { OAUTH_COOKIE, OAUTH_COOKIE_PATH } from '@/features/calendar/domain';
import { authConfig } from '@/lib/env';
import { forgetAll } from '@/server/memo';
export const runtime = 'nodejs';

/** Google redirects here with ?code&state (or ?error). Tokens never reach the browser. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  // Redirect to the public origin, never to the request host: behind a hosting proxy the
  // request URL names the internal listener (for example localhost:10000).
  const back = (query: string) =>
    Response.redirect(
      new URL(`/settings?${query}#calendar`, authConfig().baseUrl),
      303,
    );
  const deps = defaultDeps();
  if (!deps) return back('google=error&reason=not_configured');
  const jar = await cookies();
  const cookie = jar.get(OAUTH_COOKIE)?.value;
  // WI-166: deleted with the path it was set with; the default path left it in the browser.
  jar.delete({ name: OAUTH_COOKIE, path: OAUTH_COOKIE_PATH });
  const user = await owner();
  try {
    await completeOAuth(
      user,
      {
        code: url.searchParams.get('code'),
        state: url.searchParams.get('state'),
        error: url.searchParams.get('error'),
        cookie,
      },
      deps,
    );
  } catch (error) {
    const reason =
      error instanceof CalendarError ? error.code : 'exchange_failed';
    console.warn('[calendar] oauth callback rejected', reason);
    return back(`google=error&reason=${reason}`);
  }
  // WI-164: the page this returns to reads the connection and the setup steps through
  // snapshots; without this it said "connected" above a Connect button until a reload.
  forgetAll();
  syncSoon(user, { full: true });
  return back('google=connected');
}
