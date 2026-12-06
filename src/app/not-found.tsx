import Link from 'next/link';
import { buttonProps } from '@/components/ui/button-class';
import { CARD, EYEBROW, MUTED, ui } from '@/components/ui/classes';
import { cn } from '@/lib/utils';

export const metadata = { title: 'Not found' };
export default function NotFound() {
  return (
    <section className={CARD} aria-labelledby="not-found-heading">
      <p className={EYEBROW}>Not found</p>
      <h1 id="not-found-heading">That page is not here.</h1>
      <p className={ui(MUTED, 'mb-5')}>
        The link may be old, or the record was removed.
      </p>
      <Link
        prefetch={false}
        {...buttonProps({ variant: 'secondary' })}
        href="/today"
      >
        Back to Today
      </Link>
    </section>
  );
}
