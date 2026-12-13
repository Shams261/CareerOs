import type { Metadata } from 'next';
import { currentSession } from '@/server/session';
import { Landing } from '@/features/landing/landing';

export const metadata: Metadata = {
  // An absolute base for the share picture (relative URLs would resolve to the server's own host).
  metadataBase: new URL('https://usesilsila.me'),
  title: { absolute: 'Silsila · Plan once. Show up daily.' },
  description:
    'A Target, this week’s goals and today’s goals, one honest streak, and Rumi to do the work with you. Early access.',
  // The landing and the privacy notice are the two pages a search engine may read (WI-172).
  robots: { index: true, follow: false },
  alternates: { canonical: 'https://usesilsila.me/' },
  openGraph: {
    title: 'Silsila · Plan once. Show up daily.',
    description:
      'A Target, this week’s goals and today’s goals, one honest streak, and Rumi to do the work with you.',
    url: 'https://usesilsila.me/',
    siteName: 'Silsila',
    images: [{ url: '/og.png', width: 1200, height: 630 }],
  },
};

/**
 * `/` (WI-172): the landing page, which reads nothing but the session. Since WI-175 the owner
 * signed in sees it too (the owner's choice of 2026-12-13), with Open Silsila for Home in place
 * of Sign in; the installed app still opens on Home (`start_url` is /today). Sign-in stays the
 * owner's alone.
 */
export default async function Root() {
  return <Landing signedIn={Boolean(await currentSession())} />;
}
