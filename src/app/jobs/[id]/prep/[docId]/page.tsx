import { itemHref } from '@/lib/item-href';
import { RumiPose } from '@/features/agent/pose';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { areaGate } from '@/features/areas/gate';
import { dayKey, shortDate } from '@/lib/time';
import { Disclosure } from '@/components/disclosure';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { AGENT_NAME } from '@/features/agent/constants';
import { AskRumiButton } from '@/features/agent/ask-button';
import { prepDoc } from '@/features/prep/service';
import { deletePrepDocAction } from '@/features/prep/actions';
import type { Link as ItemLink, Source } from '@/features/prep/domain';
import { PlanUntilButton } from '@/features/prep/plan-button';
import { typeText } from '@/features/jobs/formats';
import { linkedTargets } from '@/features/prep/page-data';
import { buttonProps, linkProps } from '@/components/ui/button-class';
import {
  CARD,
  EYEBROW,
  PAGE_HEAD_BUTTONS,
  PAGE_HEAD_POSE,
  PREP_NOTE,
  TODAY_SUMMARY,
  ui,
} from '@/components/ui/classes';
import { cn } from '@/lib/utils';

export const metadata = { title: 'Prep doc' };

// A source's number as a small pill beside the point it backs; at least 24px square, the
// smallest target WCAG 2.5.8 allows (WI-160, UX-12: it was 21px).
const CITE =
  'inline-flex min-h-6 min-w-6 items-center justify-center rounded-[999px] border border-border px-1.5 py-0 text-[12px] font-semibold text-primary no-underline [vertical-align:1px]';
// The owner's own item a point leads to, as a tinted pill.
const ITEM_LINK =
  'rounded-pill bg-primary-soft px-2 py-0.5 text-[13px] text-ink no-underline';
// The doc's points as a spaced, bulleted list.
const POINTS = 'm-0 grid list-disc gap-2.5 pl-[18px] leading-[1.55]';

function Cites({ ids, sources }: { ids: string[]; sources: Source[] }) {
  return (
    <span className="inline-flex gap-1">
      {ids.map((id) => {
        const s = sources.find((x) => x.id === id);
        return s ? (
          <a key={id} href={`#source-${id}`} className={CITE} title={s.site}>
            {id}
          </a>
        ) : null;
      })}
    </span>
  );
}

/**
 * An interview prep doc (WI-042): research from the web with every point's sources, the
 * topics mapped to the owner's own roadmap items and problems, a seven-day plan, and
 * questions to ask. Sources are marked Official (the company's own site) or Other.
 */
export default async function PrepDocPage({
  params,
}: {
  params: Promise<{ id: string; docId: string }>;
}) {
  // Jobs off (WI-154): decided before any loader, so nothing is read or sent.
  const gate = await areaGate('jobs');
  if (gate.off) return gate.off;
  const user = gate.user;
  const { id, docId } = await params;
  const row = await prepDoc(user, docId);
  if (!row || row.applicationId !== id) notFound();
  const { doc, cited } = row;
  const asks = doc.asks ?? [],
    order = doc.order ?? [];
  const linked = [...doc.topics, ...doc.plan, ...order].flatMap((x) => x.links);
  // "From your own material" (WI-105): every item the doc points at, once, in study order.
  const material = [
    ...new Map(
      [...order, ...doc.topics].flatMap((x) => x.links).map((l) => [l.id, l]),
    ).values(),
  ];
  // Links open the item where it lives now; one removed since reads as plain text.
  const { items, problems } = await linkedTargets(user, linked);
  const href = (l: ItemLink) => {
    if (l.kind === 'problem')
      return problems.some((p) => p.id === l.id) ? `/dsa/${l.id}` : null;
    const i = items.find((x) => x.id === l.id);
    return i ? itemHref(i) : null;
  };
  const Links = ({ links }: { links: ItemLink[] }) =>
    links.length ? (
      <span className="mt-1.5 flex flex-wrap gap-1.5">
        {links.map((l) => {
          const to = href(l);
          return to ? (
            <Link key={l.id} href={to} prefetch={false} className={ITEM_LINK}>
              {l.title}
            </Link>
          ) : (
            <span key={l.id} className={ITEM_LINK}>
              {l.title}
            </span>
          );
        })}
      </span>
    ) : null;
  const written = shortDate(dayKey(row.createdAt, user.timezone));
  return (
    <>
      <Link {...linkProps()} href={`/jobs/${id}`} prefetch={false}>
        <ArrowLeft size={14} aria-hidden="true" /> {row.company}
      </Link>
      <p className={ui(EYEBROW, 'mt-4')}>Prepared with {AGENT_NAME}</p>
      <div
        className={ui(PAGE_HEAD_POSE, PAGE_HEAD_BUTTONS)}
        data-ui="page-head"
      >
        <RumiPose pose="interview-ready" size={64} className="mr-[-4px]" />
        <h1>
          {row.company} · {row.role}
        </h1>
      </div>
      {/* WI-108: practise the doc's questions with Rumi's feedback. */}
      <Link
        {...buttonProps({ variant: 'secondary', size: 'small' }, 'mt-2')}
        href={`/jobs/${id}/prep/${row.id}/mock`}
        prefetch={false}
      >
        Mock interview
      </Link>
      <p className={TODAY_SUMMARY} data-ui="today-summary">
        Written {written} from {cited.length} web{' '}
        {cited.length === 1 ? 'source' : 'sources'} ·{' '}
        {cited.filter((s) => s.official).length} official
        {row.usedJobDescription ? ' · with the job description' : ''}
      </p>
      {doc.invite && (
        <p className={PREP_NOTE}>
          From the invite:{' '}
          {doc.invite.rounds.map((r) => typeText(r.type)).join(', ') ||
            'no rounds named'}
          {doc.invite.topics.length
            ? ` · topics: ${doc.invite.topics.join(', ')}`
            : ''}
        </p>
      )}
      <div className="grid max-w-[var(--reading-max,760px)] gap-0">
        {asks.length > 0 && (
          <section className={CARD} aria-labelledby="prep-asks">
            <h2 id="prep-asks">What this round asks</h2>
            <ul className={POINTS}>
              {asks.map((p, i) => (
                <li key={i}>
                  {p.text} <Cites ids={p.sources} sources={cited} />
                </li>
              ))}
            </ul>
          </section>
        )}
        {order.length > 0 && (
          <section className={CARD} aria-labelledby="prep-order">
            <h2 id="prep-order">What to study, in order</h2>
            <ol className={POINTS}>
              {order.map((t, i) => (
                <li key={i}>
                  <strong>{t.name}</strong>: {t.why}{' '}
                  <Cites ids={t.sources} sources={cited} />
                  <Links links={t.links} />
                </li>
              ))}
            </ol>
            <PlanUntilButton docId={row.id} />
          </section>
        )}
        {material.length > 0 && (
          <section className={CARD} aria-labelledby="prep-material">
            <h2 id="prep-material">From your own material</h2>
            {Links({ links: material })}
          </section>
        )}
        {doc.process.length > 0 && (
          <section className={CARD} aria-labelledby="prep-process">
            <h2 id="prep-process">Process</h2>
            <ul className={POINTS}>
              {doc.process.map((p, i) => (
                <li key={i}>
                  {p.text} <Cites ids={p.sources} sources={cited} />
                </li>
              ))}
            </ul>
          </section>
        )}
        {doc.rounds.length > 0 && (
          <section className={CARD} aria-labelledby="prep-rounds">
            <h2 id="prep-rounds">What each round tests</h2>
            <ul className={POINTS}>
              {doc.rounds.map((r, i) => (
                <li key={i}>
                  <strong>{r.name}</strong>{' '}
                  <Cites ids={r.sources} sources={cited} />
                  <ul className="mx-0 mt-1 mb-0 list-[circle] pl-[18px]">
                    {r.tests.map((t, j) => (
                      <li key={j}>{t}</li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          </section>
        )}
        {doc.topics.length > 0 && (
          <section className={CARD} aria-labelledby="prep-topics">
            <h2 id="prep-topics">Topics, and where they are in your study</h2>
            <ul className={POINTS}>
              {doc.topics.map((t, i) => (
                <li key={i}>
                  <strong>{t.name}</strong>: {t.why}{' '}
                  <Cites ids={t.sources} sources={cited} />
                  <Links links={t.links} />
                </li>
              ))}
            </ul>
          </section>
        )}
        {doc.plan.length > 0 && (
          <section className={CARD} aria-labelledby="prep-plan">
            <h2 id="prep-plan">Seven days</h2>
            <ol className="m-0 grid list-none gap-2.5 p-0">
              {doc.plan.map((p) => (
                <li
                  key={p.day}
                  className="grid grid-cols-[64px_minmax(0,1fr)] gap-2.5"
                >
                  <span className="font-semibold">Day {p.day}</span>
                  <span>
                    {p.focus}
                    <Links links={p.links} />
                  </span>
                </li>
              ))}
            </ol>
            <AskRumiButton
              text={`Plan my next days from my ${row.company} prep doc.`}
              {...buttonProps({}, 'mt-4')}
            >
              Plan this with {AGENT_NAME}
            </AskRumiButton>
          </section>
        )}
        {doc.questions.length > 0 && (
          <section className={CARD} aria-labelledby="prep-questions">
            <h2 id="prep-questions">Questions to ask</h2>
            <ul className={POINTS}>
              {doc.questions.map((q, i) => (
                <li key={i}>{q}</li>
              ))}
            </ul>
          </section>
        )}
        <section className={CARD} aria-labelledby="prep-sources">
          <h2 id="prep-sources">Sources</h2>
          <ol className="mx-0 mt-0 mb-3 grid list-none gap-2.5 p-0">
            {cited.map((s) => (
              <li
                key={s.id}
                id={`source-${s.id}`}
                className="grid grid-cols-[40px_minmax(0,1fr)] items-start gap-2"
              >
                <span className={CITE}>{s.id}</span>
                <span className="grid gap-0.5 [overflow-wrap:anywhere]">
                  <a
                    href={s.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    {...linkProps()}
                  >
                    {s.title}
                  </a>
                  <span className="flex flex-wrap gap-2 text-[13px] text-ink-2">
                    <span
                      className={`rounded-[999px] border px-1.5 py-0 text-[12px] font-semibold ${s.official ? 'border-primary text-primary' : 'border-border'}`}
                    >
                      {s.official ? 'Official' : 'Other'}
                    </span>
                    {s.site} · found {written}
                  </span>
                </span>
              </li>
            ))}
          </ol>
          <p className={PREP_NOTE}>
            Other sources are not checked by the company; weigh them as such.
          </p>
        </section>
        <Disclosure variant="link" label="Delete this doc">
          <ActionForm action={deletePrepDocAction} label="Delete this prep doc">
            <input type="hidden" name="id" value={row.id} />
            <Button variant="destructive" size="small">
              Delete
            </Button>
          </ActionForm>
        </Disclosure>
      </div>
    </>
  );
}
