import { owner } from '@/server/db';
import { linkOptions } from '@/features/roadmap/service';
export const runtime = 'nodejs';

/**
 * The links an item's Edit form offers (WI-158, ARCH-6), behind the session and read only when
 * the form opens: a week page no longer reads and sends them for a form that is rarely opened.
 */
export async function GET() {
  const user = await owner();
  return Response.json(
    { links: await linkOptions(user.id) },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
