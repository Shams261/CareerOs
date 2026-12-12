import { CARD, SKELETON, SKELETON_LINE, ui } from '@/components/ui/classes';
/**
 * The same quiet placeholder the aside cards use, so pages do not jump while loading. Since
 * WI-168 it is a route's own `loading.tsx` only where no page below can be missing: a loading
 * boundary starts the stream, and a page that calls `notFound()` under one answers 200, not
 * 404 (Next 16, streaming.md). Pages with an `[id]` have none above them.
 */
export function PageLoading() {
  return (
    <div className={ui(CARD, SKELETON)} role="status" aria-label="Loading">
      <span className={ui(SKELETON_LINE, 'w-2/5')} />
      <span className={SKELETON_LINE} />
      <span className={ui(SKELETON_LINE, 'w-3/5')} />
    </div>
  );
}
