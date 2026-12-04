'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
// Refresh only visible, idle pages so the Now/Next card and status pills stay current.
// Five minutes: the live timer ticks on the client, and every refresh is a full server render.
const REFRESH_MS = 300000;
/** Focus and visibility often arrive together: they count as one return. */
const RETURN_GAP_MS = 2000;
/** An open side panel (WI-020) or an open details element holds the refresh. */
const busy = () =>
  document.documentElement.hasAttribute('data-panel-open') ||
  !!document.querySelector('details[open]');
export function ExecutionRefresh() {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => {
      if (
        document.visibilityState === 'visible' &&
        !busy() &&
        !['INPUT', 'TEXTAREA', 'SELECT'].includes(
          document.activeElement?.tagName ?? '',
        )
      )
        router.refresh();
    }, REFRESH_MS);
    // Coming back to the tab rechecks the time and each goal's state (WI-152): a morning goal
    // must not still say "Up next" in the afternoon. A phone brings a tab back without a
    // focus event, so the page listens for both; one return is one refresh.
    let last = 0;
    const onReturn = () => {
      if (document.visibilityState !== 'visible' || busy()) return;
      if (Date.now() - last < RETURN_GAP_MS) return;
      last = Date.now();
      router.refresh();
    };
    window.addEventListener('focus', onReturn);
    document.addEventListener('visibilitychange', onReturn);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', onReturn);
      document.removeEventListener('visibilitychange', onReturn);
    };
  }, [router]);
  return null;
}
