import Link from 'next/link';
import { interviewMentions } from './page-data';
import { areasOf, type AreaFlags } from '@/features/areas/domain';
import { linkProps } from '@/components/ui/button-class';
import { CARD, DSA_ITEM, MUTED, PLAIN_LIST } from '@/components/ui/classes';

/**
 * Read-only backlink from learning/DSA pages to interview prep and weak areas that reference
 * them. With Jobs off (WI-153) nothing is read or linked to, on every page that shows it
 * (WI-160, ARCH-13: Learn's topic page still showed them).
 */
export async function InterviewMentions({
  user,
  learningTopicId,
  dsaProblemId,
}: {
  user: { id: string } & AreaFlags;
  learningTopicId?: string;
  dsaProblemId?: string;
}) {
  if (!areasOf(user).jobs) return null;
  const items = await interviewMentions(user.id, learningTopicId, dsaProblemId);
  if (!items.length) return null;
  return (
    <section className={CARD} aria-label="Interview mentions">
      <h2>Interview mentions</h2>
      <ul className={PLAIN_LIST} data-ui="plain-list">
        {items.map((i) => (
          <li className={DSA_ITEM} data-ui="dsa-item" key={i.id}>
            <Link
              prefetch={false}
              {...linkProps()}
              href={`/jobs/${i.round.applicationId}#round-${i.round.id}`}
            >
              {i.round.application.company} — {i.round.title}
            </Link>
            <p className={MUTED}>
              {i.kind === 'GAP' ? 'Weak area' : 'Prep'}: {i.title} ·{' '}
              {i.completed ? 'done' : 'open'}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
