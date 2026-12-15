import type { NextConfig } from 'next';
import { staticSecurityHeaders } from './src/server/security';

const config: NextConfig = {
  poweredByHeader: false,
  experimental: {
    // WI-061: a page seen in the last 30 s shows at once on Back, Forward or a revisit, then
    // refreshes; a write still clears it (server actions revalidate). Menu links prefetched on
    // intent keep their data no longer than that either.
    // WI-181 (the owner's "Goal back to Home takes time"): two minutes, so going back and forth
    // between pages shows them at once; every write still clears it, and Home refreshes itself.
    // Not longer: a "Done at 9:30 PM" wait or a change from another device shows within two.
    staleTimes: { dynamic: 120, static: 120 },
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: staticSecurityHeaders(process.env.NODE_ENV === 'production'),
      },
      {
        // WI-115: Rumi's art never changes under a name it was served with: a changed picture
        // gets a new version in its path (MASCOT_VERSION), so a year's cache is safe.
        source: '/:dir(mascot|notify)/:file*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
      {
        // The service worker must always be revalidated so fixes reach devices.
        source: '/sw.js',
        headers: [
          { key: 'Cache-Control', value: 'no-cache' },
          { key: 'Service-Worker-Allowed', value: '/' },
        ],
      },
    ];
  },
};
export default config;
