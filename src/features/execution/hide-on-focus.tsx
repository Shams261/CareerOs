'use client';
import { usePathname, useSearchParams } from 'next/navigation';
import type { ReactNode } from 'react';

/**
 * Focus is the session: the sidebar's running card would double its Pause and Complete
 * there (WI-098), so it hides on /focus and stays mounted, keeping the pop-out alive.
 */
export function HideOnFocus({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return <div hidden={pathname === '/focus'}>{children}</div>;
}

/**
 * Today has its own streak in its header card (WI-152): the layout's chip steps aside there,
 * so the page shows one streak. Another day opened on Today has no card and keeps the chip.
 * It reads the query, so it is mounted inside a Suspense boundary.
 */
export function HideOnToday({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const date = useSearchParams().get('date');
  return <div hidden={pathname === '/today' && !date}>{children}</div>;
}
