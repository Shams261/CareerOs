import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { areaGate } from '@/features/areas/gate';
import { dayKey } from '@/lib/time';
import { dsaSnapshot } from '@/features/dsa/service';
import { drillDeck } from '@/features/drills/deck';
import { WhichPattern } from '@/features/drills/which-pattern';
import { buttonProps, linkProps } from '@/components/ui/button-class';
import {
  CARD,
  EYEBROW,
  PAGE_HEAD,
  PAGE_HEAD_BUTTONS,
  ui,
} from '@/components/ui/classes';
import { cn } from '@/lib/utils';

export const metadata = { title: 'Pattern quiz' };

/**
 * Which Pattern? (WI-030): ten of the owner's own problems, chosen by code (Red and Yellow
 * first, then unattempted, then the oldest seen). No AI, and nothing is recorded.
 */
export default async function Drill({
  searchParams,
}: {
  searchParams: Promise<{ topics?: string }>;
}) {
  // Practice off (WI-154): decided before any loader.
  const gate = await areaGate('practice');
  if (gate.off) return gate.off;
  const user = gate.user;
  const { problems, topics } = await dsaSnapshot(user);
  const day = dayKey(new Date(), user.timezone);
  // A mixed set from the pattern coach (WI-106): the owner's last topics only, when they hold
  // enough problems for a deck; otherwise the usual deck.
  const only = new Set(
    ((await searchParams).topics ?? '').split(',').filter(Boolean).slice(0, 6),
  );
  const mixed = only.size
    ? drillDeck(
        problems.filter((p) => only.has(p.topicId)),
        topics,
        day,
      )
    : null;
  const deck = mixed ?? drillDeck(problems, topics, day);
  return (
    <>
      <Link {...linkProps()} href="/dsa" prefetch={false}>
        <ArrowLeft size={14} aria-hidden="true" /> Practice
      </Link>
      <p className={ui(EYEBROW, 'mt-4')}>Practice</p>
      <div className={ui(PAGE_HEAD, PAGE_HEAD_BUTTONS)} data-ui="page-head">
        <h1>Pattern quiz</h1>
      </div>
      {deck ? (
        <WhichPattern deck={deck} />
      ) : (
        <section className={CARD} aria-labelledby="drill-empty">
          <h2 id="drill-empty">
            Add a few problems to Practice to drill patterns
          </h2>
          <p>The drill needs at least four problems and four topics.</p>
          <Link {...buttonProps({})} href="/dsa" prefetch={false}>
            Open Practice
          </Link>
        </section>
      )}
    </>
  );
}
