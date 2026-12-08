import Link from 'next/link';
import { itemHref } from '@/lib/item-href';
import { dayKey, shortDate } from '@/lib/time';
import { PanelButton, SidePanel } from '@/components/side-panel';
import { aiPolicyLabel, typeLabel } from '@/features/jobs/formats';
import { FormatsForm } from '@/features/jobs/forms';
import { HAIRLINE_ROW } from '../classes';
import type { ApplicationView } from '../page-data';
import { buttonProps } from '@/components/ui/button-class';
import { linkProps } from '@/components/ui/button-class';
import {
  CARD_FLAT,
  EMPTY,
  MUTED,
  PLAIN_LIST,
  SECTION_HEAD,
  ui,
} from '@/components/ui/classes';
import { cn } from '@/lib/utils';

// A format's link to its material, with room to press and to wrap.
const FORMAT_LINK = linkProps(
  'inline-block px-0 py-0.5 [overflow-wrap:anywhere]',
);

/** Interview formats and the owner's own material for each (WI-047); open applications only. */
export function FormatsCard({ v }: { v: ApplicationView }) {
  const { app, zone, loop } = v;
  return (
    <section className={CARD_FLAT} aria-labelledby="formats-heading">
      <div className={SECTION_HEAD} data-ui="section-head">
        <h2 id="formats-heading">Interview formats</h2>
        <PanelButton
          panel="formats"
          {...buttonProps({ variant: 'link' }, 'phone:min-h-11')}
        >
          {app.formats.length ? 'Edit formats' : 'Set formats'}
        </PanelButton>
      </div>
      {!loop.length && (
        <p className={EMPTY}>
          No formats yet. Tick the rounds this company uses, or add an interview
          with its type.
        </p>
      )}
      {loop.length > 0 && (
        <ul className={ui(PLAIN_LIST, 'grid')}>
          {loop.map((f) => {
            // Where an item opens is `itemHref`'s rule, set by the loader (WI-158, ARCH-10).
            const href = (i: NonNullable<typeof f.next>) =>
              i.href ?? itemHref(i);
            return (
              <li
                className={`${HAIRLINE_ROW} grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-0 py-2.5 first:pt-0 phone:grid-cols-[minmax(0,1fr)]`}
                key={f.format}
              >
                <div className="grid min-w-0 gap-0.5">
                  <strong>{typeLabel[f.format]}</strong>
                  <small className="text-[13px] text-meta">
                    {[
                      f.nextRound
                        ? `Round ${shortDate(dayKey(f.nextRound, zone))}`
                        : null,
                      f.aiPolicy ? aiPolicyLabel[f.aiPolicy] : null,
                      f.total ? `${f.done} of ${f.total} done` : null,
                    ]
                      .filter(Boolean)
                      .join(' · ') || 'From this company’s loop'}
                  </small>
                </div>
                <div className="flex min-w-0 flex-wrap justify-end gap-x-3.5 gap-y-1 text-[13px] phone:justify-start">
                  {f.guide && (
                    <Link
                      {...FORMAT_LINK}
                      href={href(f.guide)}
                      prefetch={false}
                    >
                      What it tests
                    </Link>
                  )}
                  {f.next && (
                    <Link {...FORMAT_LINK} href={href(f.next)} prefetch={false}>
                      Next: {f.next.title}
                    </Link>
                  )}
                  {!f.guide && !f.next && (
                    <span className={MUTED}>
                      No roadmap material for this yet
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <SidePanel id="formats" title="Interview formats">
        <FormatsForm id={app.id} formats={app.formats} />
      </SidePanel>
    </section>
  );
}
