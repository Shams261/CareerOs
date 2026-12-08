'use client';
import { useEffect, useState } from 'react';

/** One choice of a link picker: `learning:<id>`, `dsa-topic:<id>` or `problem:<id>`. */
export type LinkOption = { value: string; label: string };

// The forms of one panel open together (a round's prep item and weak area): one request.
let pending: Promise<LinkOption[]> | null = null;
function load() {
  pending ??= fetch('/api/roadmap/links', { cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : { links: [] }))
    .then((body: { links?: LinkOption[] }) => body.links ?? [])
    .catch(() => [])
    .finally(() => {
      pending = null;
    });
  return pending;
}

/**
 * The owner's topics and problems a form can link to, read when the form opens (WI-158,
 * ARCH-6; Jobs' prep forms since WI-160): a page no longer reads and sends a few hundred
 * options for a form that is rarely opened. Null while they load.
 */
export function useLinkOptions() {
  const [links, setLinks] = useState<LinkOption[] | null>(null);
  useEffect(() => {
    let live = true;
    load().then((l) => {
      if (live) setLinks(l);
    });
    return () => {
      live = false;
    };
  }, []);
  return links;
}
