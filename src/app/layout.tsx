import { SidebarVignette } from '@/components/landscape';
import { savedRumiButton, savedTextSize, savedTheme } from '@/server/theme';
import { themeColor } from '@/lib/theme';
import Link from 'next/link';
import { BrandLogo } from '@/components/brand';
import { inter, display } from '@/lib/fonts';
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Navigation } from '@/components/navigation';
import { RunningNow } from '@/features/execution/running';
import { HideOnFocus } from '@/features/execution/hide-on-focus';
import { PresenceBeat } from '@/features/nudges/presence';
import { RumiDrawer } from '@/features/agent/drawer';
import { aiConfig } from '@/lib/env';
import './globals.css';
import type { Viewport } from 'next';
import { currentSession } from '@/server/session';
import { LANDING_HEADER } from '@/server/landing';
import { headers } from 'next/headers';
import { signOutAction } from '@/features/auth/actions';
import { NavigationProgress } from '@/components/progress-bar-top';
import { ToastHost } from '@/components/toast';
import { CommandBar, CommandButton } from '@/features/command/bar';
import { StreakChip } from '@/features/streak/chip';
import { AttentionBell, AttentionSkeleton } from '@/features/today/attention';
import { AttentionBoundary } from '@/features/today/attention-boundary';
import { QuietBoundary } from '@/components/quiet-boundary';
import { linkProps } from '@/components/ui/button-class';
import { MUTED, ui } from '@/components/ui/classes';
import { cn } from '@/lib/utils';
import { areasOf, rumiReads } from '@/features/areas/domain';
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

/*
 * The shell (Phase B, from app.css): the sidebar and the page side by side, the sidebar's column
 * narrower below 1101px; on a phone one column, the sidebar's head a fixed strip at the top and
 * the menu a bar at the bottom. The shell carries the `shell` hook: the rules for what it holds
 * (Focus's card, Home's launcher, Rumi's round button) read it.
 */
const SHELL =
  'grid min-h-screen grid-cols-[248px_minmax(0,1fr)] grid-rows-[auto_1fr] max-[1101px]:grid-cols-[224px_minmax(0,1fr)] phone:block';
/** The sidebar and the header stay while the page scrolls (2026-12-05); on a phone it is not sticky. */
const SIDEBAR =
  'sticky top-0 col-[1] row-[1/span_2] flex h-screen flex-col gap-[35px] self-start overflow-y-auto border-r border-r-border bg-surface-2 px-6 py-[34px] phone:static phone:h-auto phone:gap-0 phone:overflow-visible phone:[border-right:0] phone:px-0 phone:pt-16 phone:pb-0';
/** The logo and search; on a phone the fixed top strip (the streak and the bell come from the header). */
const SIDEBAR_HEAD =
  'grid gap-3.5 phone:fixed phone:inset-x-0 phone:top-0 phone:z-30 phone:h-16 phone:grid-cols-[1fr_auto] phone:items-center phone:border-b phone:border-b-border phone:bg-surface-2 phone:px-[18px] phone:py-0';
/**
 * The page: centred, 1280px at most. Room under the last row for Rumi's round button (WI-062),
 * and on a wider screen a gutter on the button's side so it never sits on a row's chevron
 * (WI-141). The gutter follows the owner's saved choice too (`data-gutter`), so it stays on the
 * pages that draw no button (Rumi, Focus), and Home's day keeps inside it: the streak, the bell
 * and every page's right edge are one line (WI-168, the final audit's UX-9).
 */
const CONTENT =
  'col-[2] row-[2] mx-auto my-0 w-full max-w-(--content-max) min-w-0 px-12 pt-5 pb-9 min-[701px]:max-[1101px]:p-[25px] phone:px-[18px] phone:pt-[22px] phone:pb-[88px] min-[701px]:[[data-ui~=shell]:has([data-rumi=button])_&]:pb-[104px] phone:[[data-ui~=shell]:has([data-rumi=button])_&]:pb-[calc(148px+env(safe-area-inset-bottom))] min-[701px]:[[data-ui~=shell]:has([data-rumi=button][data-side=right])_&]:pr-24 min-[701px]:[[data-ui~=shell][data-gutter=right]_&]:pr-24';
/** The header's side room follows the page's, with the same gutter, so the bell never moves (2026-12-05). */
const APP_BAR_IN =
  'mx-auto flex h-14 w-full max-w-(--content-max) items-center justify-end gap-2 px-12 phone:h-16 phone:px-0 min-[701px]:[[data-ui~=shell]:has([data-rumi=button][data-side=right])_&]:pr-24 min-[701px]:[[data-ui~=shell][data-gutter=right]_&]:pr-24';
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
  // Signed-out pages (sign-in) render without navigation, and so does the landing page for
  // the owner signed in (WI-175: it is a page of its own, with Open Silsila).
  const [session, landing] = await Promise.all([
    currentSession(),
    headers().then((h) => h.get(LANDING_HEADER) === '1'),
  ]);
  if (!session || landing)
    return (
      <html
        lang="en"
        className={`${theme} ${inter.variable} ${display.variable}`}
        data-size={size}
      >
        <body>
          <main
            id="main"
            // The landing page (WI-172) takes the whole width; sign-in and privacy stay centred.
            className="grid min-h-screen place-items-center px-5 py-12 phone:px-4 phone:py-6 [&:has([data-ui~=landing])]:block [&:has([data-ui~=landing])]:p-0"
          >
            {children}
          </main>
        </body>
      </html>
    );
  // Practice and Jobs can be off (WI-153); the owner row comes with the session, no extra read.
  const areas = areasOf(session.user);
  return (
    <html
      lang="en"
      className={`${theme} ${inter.variable} ${display.variable}`}
      data-size={size}
    >
      <body>
        <a
          href="#main"
          className="absolute -left-[9999px] focus:top-2.5 focus:left-5 focus:z-10 focus:bg-surface focus:p-2.5"
        >
          Skip to content
        </a>
        <Suspense fallback={null}>
          <NavigationProgress />
        </Suspense>
        <div
          className={SHELL}
          data-ui="shell"
          // Rumi's button is on the right on the pages that draw it: every page keeps its gutter.
          data-gutter={
            aiConfig() && rumiButton.shown && rumiButton.side === 'right'
              ? 'right'
              : undefined
          }
        >
          <aside className={SIDEBAR} aria-label="Workspace">
            <div className={SIDEBAR_HEAD}>
              <Link
                prefetch={false}
                href="/today"
                className="look:inline-flex look:rounded-sm"
                aria-label="Silsila — Today"
              >
                <BrandLogo />
              </Link>
              <CommandButton />
            </div>
            {/* Under the search box, so it is in view on every page at any height (WI-070). */}
            <Suspense fallback={null}>
              <HideOnFocus>
                <RunningNow />
              </HideOnFocus>
            </Suspense>
            <Navigation areas={areas} />
            {/* WI-170 (ADR-045): the trail poster's vignette on every page. */}
            <SidebarVignette className="mt-auto mb-3 w-full self-stretch phone:hidden" />
            <footer
              className={ui(
                MUTED,
                'border-t border-t-border pt-3 phone:hidden',
              )}
            >
              <form action={signOutAction} className="mt-2">
                <button {...linkProps()}>Sign out</button>
              </form>
            </footer>
          </aside>
          {/* One header on every page (2026-12-05, the owner's ask): the streak and the bell stay
              at the top right while the page scrolls. On a phone it sits in the top strip. */}
          <header
            className="app-bar sticky top-0 z-20 col-start-2 row-start-1 border-b border-divider bg-canvas phone:fixed phone:right-[70px] phone:z-[31] phone:border-0 phone:bg-transparent"
            aria-label="Streak and notifications"
          >
            <div className={APP_BAR_IN}>
              {/* WI-156: a failed streak read hides the chip; the page stays. */}
              <QuietBoundary name="Streak">
                <Suspense fallback={null}>
                  <StreakChip />
                </Suspense>
              </QuietBoundary>
              <AttentionBoundary>
                <Suspense fallback={<AttentionSkeleton />}>
                  <AttentionBell />
                </Suspense>
              </AttentionBoundary>
            </div>
          </header>
          <main id="main" className={CONTENT}>
            {children}
          </main>
          <PresenceBeat />
          <CommandBar areas={areas} />
          <ToastHost />
          {/* Rumi from any page (WI-060), only where the server has AI. */}
          {aiConfig() && (
            <QuietBoundary name="Rumi">
              <Suspense fallback={null}>
                <RumiWithBrief button={rumiButton} />
              </Suspense>
            </QuietBoundary>
          )}
        </div>
      </body>
    </html>
  );
}

/**
 * Rumi's drawer (WI-060). Since WI-162 it carries no streak line (the header's pill shows it):
 * it reads what to open on when it is first opened.
 */
async function RumiWithBrief({
  button,
}: {
  button: Awaited<ReturnType<typeof savedRumiButton>>;
}) {
  const session = await currentSession();
  return (
    <RumiDrawer
      button={button}
      sees={session ? rumiReads(areasOf(session.user)) : undefined}
    />
  );
}
