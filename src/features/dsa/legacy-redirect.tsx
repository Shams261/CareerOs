'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

/**
 * A bookmark of the DSA roadmap, now that the curriculum is shown in Practice (WI-147). The
 * item named after `#item-` never reaches the server, so the browser reads it here and goes to
 * that item's lesson or problem; with no item it goes to Practice. The link is for a browser
 * without scripts.
 */
export function LegacyDsaRedirect() {
  const router = useRouter();
  useEffect(() => {
    const id = /^#item-([A-Za-z0-9_-]+)$/.exec(window.location.hash)?.[1];
    router.replace(id ? `/dsa/item/${id}` : '/dsa');
  }, [router]);
  return (
    <section className="card">
      <p>
        The DSA curriculum is in Practice now.{' '}
        <Link className="link" href="/dsa" prefetch={false}>
          Open Practice
        </Link>
      </p>
    </section>
  );
}
