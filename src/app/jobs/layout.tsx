import { owner } from '@/server/db';
import { areasOf } from '@/features/areas/domain';
import { AreaOff } from '@/features/areas/off';

/** Jobs is optional (WI-153): while it is off, every page under /jobs says so instead. */
export default async function JobsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // The owner row comes with the request's session: no extra read.
  if (!areasOf(await owner()).jobs) return <AreaOff area="jobs" />;
  return children;
}
