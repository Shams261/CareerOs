import Link from 'next/link';
import { buttonProps } from '@/components/ui/button-class';
import { CARD, EYEBROW, MUTED, ui } from '@/components/ui/classes';

export const metadata = { title: 'Not found' };
/** A roadmap or a week that is not the owner's, or is gone: the way back is the Roadmap (WI-158). */
export default function RoadmapNotFound() {
  return (
    <section className={CARD} aria-labelledby="not-found-heading">
      <p className={EYEBROW}>Not found</p>
      <h1 id="not-found-heading">That roadmap is not here.</h1>
      <p className={ui(MUTED, 'mb-5')}>
        The link may be old, or the roadmap was deleted.
      </p>
      <Link
        prefetch={false}
        {...buttonProps({ variant: 'secondary' })}
        href="/roadmap"
      >
        Back to Roadmap
      </Link>
    </section>
  );
}
