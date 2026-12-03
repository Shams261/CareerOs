'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { RumiMark } from '@/features/agent/mark';
import {
  Sun,
  CalendarDays,
  Route,
  Code2,
  Briefcase,
  TrendingUp,
  Settings,
  Ellipsis,
  X,
} from 'lucide-react';
// Labels say what you do there; routes are unchanged. Ask Rumi (WI-040) closes the menu since
// WI-060: Rumi opens from the round button on every page. The phone bar holds the daily places;
// the rest sit behind More on a phone. Learn (/learn) stays reachable by URL and from item links
// but is off the menu since WI-012.
/** Rumi's own mark in the menu (WI-111), sized like the line icons beside it. */
function RumiNavMark({ size }: { size?: number; 'aria-hidden'?: 'true' }) {
  return <RumiMark size={(size ?? 18) + 4} />;
}
const items = [
  ['/today', 'Today', Sun],
  ['/calendar', 'Plan', CalendarDays],
  ['/roadmap', 'Roadmap', Route],
  ['/dsa', 'Practice', Code2],
  ['/progress', 'Progress', TrendingUp],
  ['/jobs', 'Jobs', Briefcase],
  ['/settings', 'Settings', Settings],
  ['/rumi', 'Ask Rumi', RumiNavMark],
] as const;
/**
 * The phone bar: the places used daily. Since WI-150 Practice and Progress are on it; Plan and
 * Jobs sit behind More. Weekly review is reached from Progress.
 */
const PHONE = ['/today', '/dsa', '/roadmap', '/progress'] as const;
/** The phone bar's shorter words. */
const SHORT: Record<string, string> = { '/rumi': 'Rumi' };
const bar = PHONE.map((href) => items.find((i) => i[0] === href)!);
const rest = items.filter(
  ([href]) => !(PHONE as readonly string[]).includes(href),
);

/**
 * A menu link that loads its page when the owner points at it (WI-061): hover, focus or touch
 * starts the prefetch, so the click shows the page at once. List links never prefetch (WI-010).
 */
function MenuLink({
  href,
  current,
  children,
}: {
  href: string;
  current: 'page' | undefined;
  children: ReactNode;
}) {
  const [intent, setIntent] = useState(false);
  const show = () => setIntent(true);
  return (
    <Link
      href={href}
      prefetch={intent}
      aria-current={current}
      onMouseEnter={show}
      onFocus={show}
      onTouchStart={show}
    >
      {children}
    </Link>
  );
}

export function Navigation() {
  const path = usePathname();
  const [more, setMore] = useState(false);
  // The sheet closes on navigation (derived from the previous path) and on Escape.
  const [seenPath, setSeenPath] = useState(path);
  if (path !== seenPath) {
    setSeenPath(path);
    setMore(false);
  }
  useEffect(() => {
    if (!more) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMore(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [more]);
  const current = (href: string) =>
    path === href || path.startsWith(`${href}/`) ? 'page' : undefined;
  const moreIsCurrent = rest.some(([href]) => current(href));
  return (
    <>
      <nav className="nav" aria-label="Main navigation">
        {items.map(([href, title, Icon]) => (
          <MenuLink key={href} href={href} current={current(href)}>
            <Icon size={18} aria-hidden="true" />
            {title}
          </MenuLink>
        ))}
      </nav>
      <nav className="nav-bar" aria-label="Main navigation">
        {bar.map(([href, title, Icon]) => (
          <MenuLink key={href} href={href} current={current(href)}>
            <Icon size={20} aria-hidden="true" />
            <span>{SHORT[href] ?? title}</span>
          </MenuLink>
        ))}
        <button
          type="button"
          aria-expanded={more}
          aria-controls="nav-more"
          aria-current={!more && moreIsCurrent ? 'page' : undefined}
          onClick={() => setMore((m) => !m)}
        >
          {more ? (
            <X size={20} aria-hidden="true" />
          ) : (
            <Ellipsis size={20} aria-hidden="true" />
          )}
          <span>{more ? 'Close' : 'More'}</span>
        </button>
      </nav>
      {more && (
        <div className="nav-more" id="nav-more" role="dialog" aria-label="More">
          {rest.map(([href, title, Icon]) => (
            <Link
              key={href}
              href={href}
              prefetch={false}
              aria-current={current(href)}
            >
              <Icon size={18} aria-hidden="true" />
              {title}
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
