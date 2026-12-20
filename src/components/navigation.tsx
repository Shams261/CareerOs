'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { RumiMark } from '@/features/agent/mark';
import { navPlaces, type Areas } from '@/features/areas/domain';
import {
  House,
  Target,
  Route,
  Code2,
  Briefcase,
  TrendingUp,
  Settings,
  Ellipsis,
  X,
} from 'lucide-react';
// Labels say what you do there; routes are unchanged. Since WI-152 (ADR-036) the order follows
// the day: Home (/today), Goal (/calendar: the Target, the week's goals, the days), then where
// the work is done and seen. Rumi opens from the round button on every page as well. The phone
// bar holds the daily places; the rest sit behind More on a phone. Learn (/learn) stays
// reachable by URL and from item links but is off the menu since WI-012.
/** Rumi's own mark in the menu (WI-111), sized like the line icons beside it. */
function RumiNavMark({ size }: { size?: number; 'aria-hidden'?: 'true' }) {
  return <RumiMark size={(size ?? 18) + 4} />;
}
const items = [
  ['/today', 'Home', House],
  ['/calendar', 'Goal', Target],
  ['/dsa', 'Practice', Code2],
  // Roadmap under Practice, Progress under both (WI-184, the owner's order of 2026-12-20).
  ['/roadmap', 'Roadmap', Route],
  ['/progress', 'Progress', TrendingUp],
  ['/jobs', 'Jobs', Briefcase],
  // WI-162 (audit F): the menu says Rumi; "Ask Rumi" stays the words of a hand-over.
  ['/rumi', 'Rumi', RumiNavMark],
  ['/settings', 'Settings', Settings],
] as const;
/**
 * The phone bar: the places used daily. Since WI-152 they are Home, Goal, Practice and
 * Progress; Roadmap, Jobs, Rumi and Settings sit behind More. Weekly review is reached from
 * Progress, where the week is closed (WI-157). Since WI-153 Practice and Jobs can be off (`navPlaces`): an area that is off is not
 * listed, and with Practice off Roadmap takes its slot in the bar.
 */
/** The phone bar's shorter words. */
const SHORT: Record<string, string> = { '/rumi': 'Rumi' };
/** The sidebar's list; it gives way to the phone bar on a phone. Hook `nav`: Rumi's lids rest in it. */
const NAV =
  'grid gap-[7px] [scrollbar-color:var(--border-strong)_transparent] [scrollbar-width:thin] phone:hidden phone:gap-1 phone:overflow-auto phone:px-0 phone:pt-[3px] phone:pb-[7px]';
/** A place in the list: tinted with a teal edge while open, grey under the pointer otherwise. */
const NAV_LINK =
  'flex min-h-11 items-center gap-3 rounded-[10px] px-3.5 py-3 text-[14px] font-medium text-meta motion-safe:[transition:background-color_var(--motion-fast)_var(--motion-easing),border-color_var(--motion-fast)_var(--motion-easing)] hover:bg-primary-soft hover:font-semibold hover:text-primary hover:not-aria-[current=page]:bg-subtle hover:not-aria-[current=page]:text-ink aria-[current=page]:bg-primary-soft aria-[current=page]:font-semibold aria-[current=page]:text-primary aria-[current=page]:[box-shadow:inset_3px_0_0_var(--primary)] phone:px-3 phone:py-2.5 phone:whitespace-nowrap';
/** The phone's bottom bar; it steps aside while Focus is open (WI-058). */
const NAV_BAR =
  'hidden phone:fixed phone:inset-x-0 phone:bottom-0 phone:z-20 phone:grid phone:grid-cols-[repeat(5,1fr)] phone:border-t phone:border-t-border phone:bg-surface phone:px-1 phone:pt-1.5 phone:pb-[calc(6px+env(safe-area-inset-bottom))] [[data-ui~=shell]:has([data-ui~=focus-card])_&]:hidden';
/** A place in the bar: its icon over its word; teal while open. */
const NAV_BAR_ITEM =
  'phone:flex phone:min-h-12 phone:cursor-pointer phone:flex-col phone:items-center phone:gap-[3px] phone:rounded-sm phone:px-0.5 phone:py-1.5 phone:text-[11px] phone:font-medium phone:text-meta phone:aria-[current=page]:bg-primary-soft phone:aria-[current=page]:font-semibold phone:aria-[current=page]:text-primary phone:aria-expanded:bg-primary-soft phone:aria-expanded:font-semibold phone:aria-expanded:text-primary';
/** More's sheet over the bar. */
const NAV_MORE =
  'hidden phone:fixed phone:inset-x-0 phone:bottom-[calc(66px+env(safe-area-inset-bottom))] phone:z-[19] phone:grid phone:gap-1 phone:border-t phone:border-t-border phone:bg-surface phone:p-3 phone:[box-shadow:var(--shadow-md)] phone:motion-safe:animate-[silsila-rise_var(--motion-normal)_var(--motion-easing)_both]';
const NAV_MORE_LINK =
  'phone:flex phone:min-h-11 phone:items-center phone:gap-3 phone:rounded-sm phone:px-3.5 phone:py-2.5 phone:text-[14px] phone:font-medium phone:text-meta phone:aria-[current=page]:bg-primary-soft phone:aria-[current=page]:font-semibold phone:aria-[current=page]:text-primary';
const place = (href: string) => items.find((i) => i[0] === href)!;

/**
 * A menu link that loads its page when the owner points at it (WI-061): hover, focus or touch
 * starts the prefetch, so the click shows the page at once. List links never prefetch (WI-010).
 */
function MenuLink({
  href,
  current,
  className,
  children,
}: {
  href: string;
  current: 'page' | undefined;
  className: string;
  children: ReactNode;
}) {
  const [intent, setIntent] = useState(false);
  const show = () => setIntent(true);
  return (
    <Link
      href={href}
      prefetch={intent}
      aria-current={current}
      className={className}
      onMouseEnter={show}
      onFocus={show}
      onTouchStart={show}
    >
      {children}
    </Link>
  );
}

export function Navigation({ areas }: { areas: Areas }) {
  const path = usePathname();
  const places = navPlaces(areas);
  const menu = places.menu.map(place);
  const bar = places.bar.map(place);
  const rest = places.more.map(place);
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
      <nav className={NAV} data-ui="nav" aria-label="Main navigation">
        {menu.map(([href, title, Icon]) => (
          <MenuLink
            key={href}
            href={href}
            current={current(href)}
            className={NAV_LINK}
          >
            <Icon size={18} aria-hidden="true" />
            {title}
          </MenuLink>
        ))}
      </nav>
      {/* Its own name (WI-160): two landmarks named alike read as one to a screen reader. */}
      <nav className={NAV_BAR} aria-label="Bottom navigation">
        {bar.map(([href, title, Icon]) => (
          <MenuLink
            key={href}
            href={href}
            current={current(href)}
            className={NAV_BAR_ITEM}
          >
            <Icon size={20} aria-hidden="true" />
            <span>{SHORT[href] ?? title}</span>
          </MenuLink>
        ))}
        <button
          type="button"
          className={NAV_BAR_ITEM}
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
        <div className={NAV_MORE} id="nav-more" role="dialog" aria-label="More">
          {rest.map(([href, title, Icon]) => (
            <Link
              key={href}
              href={href}
              prefetch={false}
              aria-current={current(href)}
              className={NAV_MORE_LINK}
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
