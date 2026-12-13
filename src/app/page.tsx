import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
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
 * `/` (WI-172): the owner goes straight to Home; anyone else sees the landing page, which reads
 * nothing but the session. Sign-in stays the owner's alone.
 */
export default async function Root() {
  if (await currentSession()) redirect('/today');
  return <Landing />;
}
