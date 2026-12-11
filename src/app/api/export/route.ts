import { owner } from '@/server/db';
import { exportOwnerData } from '@/server/export';
import { dayKey } from '@/lib/time';
export const runtime = 'nodejs';

/** Authenticated JSON download of the owner's Silsila data (see server/export.ts exclusions). */
export async function GET() {
  const user = await owner();
  const data = await exportOwnerData(user.id);
  // WI-164: named for the product and the owner's own day (it was "careeros-export-" with the
  // UTC date, so an evening download carried tomorrow's date). The file's `format` field keeps
  // its technical name.
  const day = dayKey(new Date(data.exportedAt), user.timezone);
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="silsila-export-${day}.json"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
