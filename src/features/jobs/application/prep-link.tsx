import Link from 'next/link';
import { ChevronRight } from 'lucide-react';

// A small line under the item's title, in line with it (past the 22px box and its gap).
const META =
  'ml-8 text-[13px] text-meta [overflow-wrap:anywhere] phone:ml-[34px]';
const META_LINK =
  'inline-flex min-h-6 items-center gap-0.5 text-meta no-underline hover:text-primary hover:underline';

/**
 * Where a prep item points, as a meta line under its title (WI-160, UX-2): "Practice: LRU
 * cache ›", "Learn: PostgreSQL — Isolation levels ›", or a Practice topic without a link.
 */
export function PrepLink({
  item,
}: {
  item: {
    learningTopic: {
      id: string;
      title: string;
      subject: { name: string };
    } | null;
    dsaProblem: { id: string; title: string } | null;
    dsaTopic: { id: string; name: string } | null;
  };
}) {
  const link = item.learningTopic
    ? {
        href: `/learn/topics/${item.learningTopic.id}`,
        text: `Learn: ${item.learningTopic.subject.name} — ${item.learningTopic.title}`,
      }
    : item.dsaProblem
      ? {
          href: `/dsa/${item.dsaProblem.id}`,
          text: `Practice: ${item.dsaProblem.title}`,
        }
      : null;
  if (link)
    return (
      <span className={META}>
        <Link prefetch={false} className={META_LINK} href={link.href}>
          {link.text}
          <ChevronRight size={12} aria-hidden="true" />
        </Link>
      </span>
    );
  if (item.dsaTopic)
    return <span className={META}>Practice topic: {item.dsaTopic.name}</span>;
  return null;
}
