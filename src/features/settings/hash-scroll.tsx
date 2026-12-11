'use client';
import { useEffect } from 'react';

/**
 * WI-164: a link to a group (`/settings#rumi`, the return from Google at `#google-heading`)
 * lands on that group after a full page load. The browser's own jump ran before the groups
 * had their height, so eleven loads in eighteen stayed at the top. A panel's id is left to the
 * panel, which opens on its hash by itself.
 */
export function HashScroll() {
  useEffect(() => {
    const go = () => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      const el = id ? document.getElementById(id) : null;
      if (el && !el.closest('[role="dialog"]'))
        el.scrollIntoView({ block: 'start' });
    };
    const frame = requestAnimationFrame(go);
    // Once more when late content has settled, unless the owner has already moved the page.
    const late = setTimeout(() => {
      if (window.scrollY === 0) go();
    }, 300);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(late);
    };
  }, []);
  return null;
}
