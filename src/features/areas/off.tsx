import Link from 'next/link';
import { linkProps } from '@/components/ui/button-class';
import { PAGE_HEAD } from '@/components/ui/classes';
import { AREAS, type AreaKey } from './domain';

/**
 * An area's pages while it is off (WI-153): one line and the way back. Never a 404, never a
 * redirect; the records are all still there.
 */
export function AreaOff({ area }: { area: AreaKey }) {
  const { label } = AREAS[area];
  return (
    <section aria-labelledby="area-off-heading">
      <div className={PAGE_HEAD} data-ui="page-head">
        <h1 id="area-off-heading">{label}</h1>
      </div>
      <p className="m-0 mb-3 text-ink-2">{label} is off.</p>
      <Link {...linkProps()} href="/settings#areas" prefetch={false}>
        Turn it on in Settings
      </Link>
    </section>
  );
}
