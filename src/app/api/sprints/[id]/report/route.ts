import { owner } from '@/server/db';
import { sprintPage } from '@/features/sprint/page-data';
import { sprintReportHtml } from '@/features/sprint/report-html';
export const runtime = 'nodejs';

/** A kept sprint's report as one HTML file (WI-169); another owner's id is a 404. */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await owner();
  const sprint = await sprintPage(user, (await params).id);
  return new Response(sprintReportHtml(sprint), {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Disposition': `attachment; filename="silsila-sprint-${sprint.endedOn}-${sprint.id.slice(-6)}.html"`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
