import { notFound } from 'next/navigation';
import { owner } from '@/server/db';
import { sprintData } from '@/features/sprint/page-data';
export const runtime = 'nodejs';

/** A kept sprint's export as it was on the day it was kept (WI-169). */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await owner();
  const { id } = await params;
  const sprint = await sprintData(user, id);
  if (!sprint) notFound();
  const day = sprint.endedOn.toISOString().slice(0, 10);
  return new Response(JSON.stringify(sprint.data, null, 2), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="silsila-sprint-data-${day}-${id.slice(-6)}.json"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
