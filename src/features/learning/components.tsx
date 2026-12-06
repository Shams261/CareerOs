import Link from 'next/link';
import {
  calendarDate,
  dueState,
  statusLabel,
  type ReviewTopic,
} from './domain';
import { shortDate } from '@/lib/time';
import { CornerDownRight } from 'lucide-react';
import { linkProps } from '@/components/ui/button-class';
import { DSA_ITEM, MUTED, PLAIN_LIST } from '@/components/ui/classes';
export function TopicList({
  topics,
  day,
}: {
  topics: (ReviewTopic & {
    title: string;
    subject: { name: string; status: string };
    parentId?: string | null;
  })[];
  day: string;
}) {
  return topics.length ? (
    <ul className={PLAIN_LIST} data-ui="plain-list">
      {topics.map((t) => (
        <li className={DSA_ITEM} data-ui="dsa-item" key={t.id}>
          <div>
            <Link
              prefetch={false}
              {...linkProps()}
              href={`/learn/topics/${t.id}`}
            >
              {t.parentId ? (
                <CornerDownRight size={12} aria-hidden="true" />
              ) : null}{' '}
              {t.title}
            </Link>
            <p className={MUTED}>
              {t.subject.name} · {statusLabel(t.status)}
            </p>
          </div>
          <span className={MUTED}>
            {t.nextReviewDate
              ? `${shortDate(calendarDate(t.nextReviewDate))} · ${dueState(t, day)}`
              : 'Not scheduled'}
          </span>
        </li>
      ))}
    </ul>
  ) : (
    <p className={MUTED}>No topics in this view.</p>
  );
}
