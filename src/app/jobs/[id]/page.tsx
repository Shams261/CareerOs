import { notFound } from 'next/navigation';
import { areaGate, areaOffTitle } from '@/features/areas/gate';
import { applicationDetail } from '@/features/jobs/service';
import { applicationPage } from '@/features/jobs/page-data';
import { ApplicationHead } from '@/features/jobs/application/head';
import { NextMove } from '@/features/jobs/application/next-move';
import { Interviews } from '@/features/jobs/application/interviews';
import { Timeline } from '@/features/jobs/application/timeline';
import { ApplicationRail } from '@/features/jobs/application/rail';
import { addressId } from '@/lib/validation';
/** The tab names the company; an id that is not the owner's answers 404 (WI-090). */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  // Jobs off (WI-154): the tab says so, and nothing is read.
  const gate = await areaGate('jobs');
  if (gate.off) return areaOffTitle('jobs');
  const user = gate.user,
    // WI-166: an address that cannot be an id (a NUL byte, say) is not found, unread.
    id = addressId((await params).id);
  const app = id ? await applicationDetail(user, id) : null;
  if (!app) notFound();
  return { title: `${app.company} · Jobs` };
}

/** One application (WI-022, redrawn in WI-096): its sections read from one loader (WI-126). */
export default async function Application({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ timeline?: string }>;
}) {
  // Jobs off (WI-154): decided before any loader, so nothing is read or sent.
  const gate = await areaGate('jobs');
  if (gate.off) return gate.off;
  const user = gate.user,
    id = addressId((await params).id),
    { timeline } = await searchParams;
  // WI-166: an address that cannot be an id is not found, before any read.
  if (!id) notFound();
  // The whole timeline only when asked for (WI-160, ARCH-12).
  const v = await applicationPage(user, id, new Date(), timeline === 'all');
  if (!v) notFound();
  return (
    <>
      <ApplicationHead v={v} />
      {/* The sections beside the details; one column below 1101px. */}
      <div className="grid grid-cols-[minmax(0,1.8fr)_minmax(260px,1fr)] gap-6 max-[1101px]:grid-cols-[1fr]">
        <section>
          <NextMove v={v} />
          <Interviews v={v} />
          <Timeline v={v} />
        </section>
        <aside>
          <ApplicationRail v={v} />
        </aside>
      </div>
    </>
  );
}
