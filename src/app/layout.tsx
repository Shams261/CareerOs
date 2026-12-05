import { savedRumiButton, savedTextSize, savedTheme } from '@/server/theme';
import { themeColor } from '@/lib/theme';
import Link from 'next/link';
import { BrandLogo } from '@/components/brand';
import { inter, display } from '@/lib/fonts';
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Navigation } from '@/components/navigation';
import { RunningNow } from '@/features/execution/running';
import { HideOnFocus, HideOnToday } from '@/features/execution/hide-on-focus';
import { PresenceBeat } from '@/features/nudges/presence';
import { RumiDrawer } from '@/features/agent/drawer';
import { aiConfig } from '@/lib/env';
import './globals.css';
import type { Viewport } from 'next';
import { currentSession } from '@/server/session';
import { signOutAction } from '@/features/auth/actions';
import { NavigationProgress } from '@/components/progress-bar-top';
import { ToastHost } from '@/components/toast';
import { CommandBar, CommandButton } from '@/features/command/bar';
import { StreakChip } from '@/features/streak/chip';
import { AttentionBell, AttentionSkeleton } from '@/features/today/attention';
import { AttentionBoundary } from '@/features/today/attention-boundary';
import { streakFacts } from '@/features/streak/domain';
import { streakFor } from '@/features/streak/service';
export const metadata: Metadata = {
  title: { default: 'Silsila', template: '%s · Silsila' },
  description:
    'Plan once. Show up daily. A calm system for daily execution and steady progress.',
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: 'Silsila', statusBarStyle: 'default' },
  icons: {
    icon: [
      { url: '/icons/favicon.svg', type: 'image/svg+xml' },
      { url: '/icons/favicon-32.png', sizes: '32x32', type: 'image/png' },
    ],
    apple: '/apple-touch-icon.png',
  },
};
export async function generateViewport(): Promise<Viewport> {
  return {
    themeColor: themeColor(await savedTheme()),
    width: 'device-width',
    initialScale: 1,
  };
}
export const dynamic = 'force-dynamic';
export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [theme, size, rumiButton] = await Promise.all([
    savedTheme(),
    savedTextSize(),
    savedRumiButton(),
  ]);
  // Signed-out pages (sign-in) render without navigation.
  if (!(await currentSession()))
    return (
      <html
        lang="en"
        className={`${theme} ${inter.variable} ${display.variable}`}
        data-size={size}
      >
        <body>
          <main id="main" className="login-shell">
            {children}
          </main>
        </body>
      </html>
    );
  return (
    <html
      lang="en"
      className={`${theme} ${inter.variable} ${display.variable}`}
      data-size={size}
    >
      <body>
        <a href="#main" className="skip">
          Skip to content
        </a>
        <Suspense fallback={null}>
          <NavigationProgress />
        </Suspense>
        <div className="shell">
          <aside className="sidebar" aria-label="Workspace">
            <div className="sidebar-head">
              <div className="flex min-w-0 items-center justify-between gap-2">
                <Link
                  prefetch={false}
                  href="/today"
                  className="brand-home"
                  aria-label="Silsila — Today"
                >
                  <BrandLogo />
                </Link>
                {/* The streak on every page (WI-150); Today shows its own (WI-152). */}
                <span className="flex items-center gap-2">
                  <Suspense fallback={null}>
                    <HideOnToday>
                      <StreakChip />
                    </HideOnToday>
                  </Suspense>
                  {/* The bell on every page (2026-12-04): notifications and to-dos. */}
                  <AttentionBoundary>
                    <Suspense fallback={<AttentionSkeleton />}>
                      <AttentionBell />
                    </Suspense>
                  </AttentionBoundary>
                </span>
              </div>
              <CommandButton className="command-button" />
            </div>
            {/* Under the search box, so it is in view on every page at any height (WI-070). */}
            <Suspense fallback={null}>
              <HideOnFocus>
                <RunningNow />
              </HideOnFocus>
            </Suspense>
            <Navigation />
            <footer className="muted mt-auto">
              <form action={signOutAction} className="mt-2">
                <button className="link">Sign out</button>
              </form>
            </footer>
          </aside>
          <main id="main" className="content">
            {children}
          </main>
          <PresenceBeat />
          <CommandBar />
          <ToastHost />
          {/* Rumi from any page (WI-060), only where the server has AI. */}
          {aiConfig() && (
            <Suspense fallback={null}>
              <RumiWithBrief button={rumiButton} />
            </Suspense>
          )}
        </div>
      </body>
    </html>
  );
}

/** Rumi's drawer with the streak and the week it opens on (WI-150); a memoized read. */
async function RumiWithBrief({
  button,
}: {
  button: Awaited<ReturnType<typeof savedRumiButton>>;
}) {
  const session = await currentSession();
  const brief = session ? streakFacts(await streakFor(session.user)) : null;
  return <RumiDrawer button={button} brief={brief} />;
}
