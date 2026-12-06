import { CARD, SKELETON, SKELETON_LINE, ui } from '@/components/ui/classes';
import { cn } from '@/lib/utils';
/** The same quiet placeholder the aside cards use, so pages do not jump while loading. */
export default function Loading() {
  return (
    <div className={ui(CARD, SKELETON)} role="status" aria-label="Loading">
      <span className={ui(SKELETON_LINE, 'w-2/5')} />
      <span className={SKELETON_LINE} />
      <span className={ui(SKELETON_LINE, 'w-3/5')} />
    </div>
  );
}
