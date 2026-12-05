import Link from 'next/link';
import { dayKey, shortDate } from '@/lib/time';
import { PanelButton, SidePanel } from '@/components/side-panel';
import { aiPolicyLabel, typeLabel } from '@/features/jobs/formats';
import { FormatsForm } from '@/features/jobs/forms';
import { HAIRLINE_ROW } from '../classes';
import type { ApplicationView } from '../page-data';

// A format's link to its material, with room to press and to wrap.
const FORMAT_LINK = 'link inline-block px-0 py-0.5 [overflow-wrap:anywhere]';

/** Interview formats and the owner's own material for each (WI-047); open applications only. */
export function FormatsCard({ v }: { v: ApplicationView }) {
  const { app, zone, loop } = v;
  return (
    <section className="card flat" aria-labelledby="formats-heading">
      <div className="section-head">
        <h2 id="formats-heading">Interview formats</h2>
        <PanelButton panel="formats" className="link-button">
          {app.formats.length ? 'Edit formats' : 'Set formats'}
        </PanelButton>
      </div>
      {!loop.length && (
        <p className="empty">
          No formats yet. Tick the rounds this company uses, or add an interview
          with its type.
        </p>
      )}
      {loop.length > 0 && (
        <ul className="plain-list grid">
          {loop.map((f) => {
            const href = (i: NonNullable<typeof f.next>) =>
              i.dsaProblemId
                ? `/dsa/${i.dsaProblemId}?from=${i.id}`
                : (i.href ??
                  `/roadmap/${i.roadmapId}?section=${encodeURIComponent(i.section)}#item-${i.id}`);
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
                      className={FORMAT_LINK}
                      href={href(f.guide)}
                      prefetch={false}
                    >
                      What it tests
                    </Link>
                  )}
                  {f.next && (
                    <Link
                      className={FORMAT_LINK}
                      href={href(f.next)}
                      prefetch={false}
                    >
                      Next: {f.next.title}
                    </Link>
                  )}
                  {!f.guide && !f.next && (
                    <span className="muted">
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
