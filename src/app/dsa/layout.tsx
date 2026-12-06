import { owner } from '@/server/db';
import { areasOf } from '@/features/areas/domain';
import { AreaOff } from '@/features/areas/off';

/** Practice is optional (WI-153): while it is off, every page under /dsa says so instead. */
export default async function PracticeLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // The owner row comes with the request's session: no extra read.
  if (!areasOf(await owner()).practice) return <AreaOff area="practice" />;
  return children;
}
