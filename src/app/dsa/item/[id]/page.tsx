import { notFound, redirect } from 'next/navigation';
import { areaGate } from '@/features/areas/gate';
import { itemDestination } from '@/features/dsa/page-data';

/**
 * Where an old roadmap item link lands (WI-147): its Practice lesson, its canonical problem,
 * or its roadmap week. Used by bookmarks of the legacy DSA roadmap (`#item-<id>`, read in the
 * browser because a fragment never reaches the server). An id that is not the owner's is a 404.
 */
export default async function ItemRedirect({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  // Practice off (WI-154): decided before any loader.
  const gate = await areaGate('practice');
  if (gate.off) return gate.off;
  const user = gate.user,
    { id } = await params;
  const href = await itemDestination(user, id);
  if (!href) notFound();
  redirect(href);
}
