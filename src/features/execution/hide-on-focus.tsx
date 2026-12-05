'use client';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

/**
 * Focus is the session: the sidebar's running card would double its Pause and Complete
 * there (WI-098), so it hides on /focus and stays mounted, keeping the pop-out alive.
 */
export function HideOnFocus({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  // With no session the wrapper is empty and takes no room (it was a second gap in the sidebar).
  return (
    <div
      className="empty:hidden phone:px-[18px] phone:pt-3"
      hidden={pathname === '/focus'}
    >
      {children}
    </div>
  );
}
