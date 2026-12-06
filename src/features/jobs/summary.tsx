import Link from 'next/link';
import { interviewMentions } from './page-data';
import { linkProps } from '@/components/ui/button-class';
import { CARD, DSA_ITEM, MUTED, PLAIN_LIST } from '@/components/ui/classes';

/** Read-only backlink from learning/DSA pages to interview prep and weak areas that reference them. */
export async function InterviewMentions({
  userId,
  learningTopicId,
  dsaProblemId,
}: {
  userId: string;
  learningTopicId?: string;
  dsaProblemId?: string;
}) {
  const items = await interviewMentions(userId, learningTopicId, dsaProblemId);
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
