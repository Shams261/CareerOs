import { ConfirmDelete } from '@/components/confirm-delete';
import { deleteApplicationAction } from '@/features/deletes/actions';
import { ResourceLink } from '@/components/resource-link';
import { Disclosure } from '@/components/disclosure';
import { PanelButton, SidePanel } from '@/components/side-panel';
import { DetailsForm } from '@/features/jobs/forms';
import { AGENT_NAME } from '@/features/agent/constants';
import { PrepTools } from './prep-tools';
import { RAIL_HEAD, RAIL_HEADING } from '../classes';
import type { ApplicationView } from '../page-data';
import { buttonProps } from '@/components/ui/button-class';
import {
  CARD,
  LEARNING_NOTES,
  MUTED,
  PANEL_DANGER,
  ui,
} from '@/components/ui/classes';
import { cn } from '@/lib/utils';

/** Prepare with Rumi when no round holds it, Details and the edit panel. */
export function ApplicationRail({ v }: { v: ApplicationView }) {
  const { app, showPrep, prepRound, details } = v;
  return (
    <>
      {showPrep && !prepRound && (
        <section
          className={ui(CARD, 'rail-card')}
          aria-labelledby="prep-heading"
        >
          <div className={RAIL_HEAD}>
            <h2 id="prep-heading" className={RAIL_HEADING}>
              Prepare with {AGENT_NAME}
            </h2>
          </div>
          <PrepTools v={v} />
        </section>
      )}
      {/* One Details card (WI-096): only the lines that exist, Edit opens the panel. */}
      <section
        className={ui(CARD, 'rail-card')}
        aria-labelledby="details-heading"
      >
        <div className={RAIL_HEAD}>
          <h2 id="details-heading" className={RAIL_HEADING}>
            Details
          </h2>
          <PanelButton panel="details" {...buttonProps({ variant: 'link' })}>
            {details.length ? 'Edit' : 'Add details'}
          </PanelButton>
        </div>
        {details.length > 0 && (
          <dl className="m-0 grid gap-1.5">
            {details.map(([k, v]) => (
              <div
                key={k}
                className="grid grid-cols-[96px_minmax(0,1fr)] gap-2 text-[14px] phone:grid-cols-[84px_minmax(0,1fr)]"
              >
                <dt className={ui(MUTED, 'text-[13px]')}>{k}</dt>
                <dd
                  className={ui(LEARNING_NOTES, 'm-0 [overflow-wrap:anywhere]')}
                >
                  {v}
                </dd>
              </div>
            ))}
          </dl>
        )}
        {app.jobDescription && (
          <Disclosure variant="link" label="Job description" className="mt-3">
            <p className={LEARNING_NOTES}>{app.jobDescription}</p>
          </Disclosure>
        )}
        {app.resources.map((r) => (
          <p key={r.id} className="mt-2">
            <ResourceLink url={r.url}>{r.title}</ResourceLink>
          </p>
        ))}
      </section>
      <SidePanel id="details" title="Edit application">
        <DetailsForm app={app} />
        <div className={PANEL_DANGER}>
          <h3 data-panel-focus="delete" tabIndex={-1}>
            Delete
          </h3>
          <ConfirmDelete
            action={deleteApplicationAction}
            id={app.id}
            label="Delete application"
            question={`Delete ${app.company}${app.rounds.length ? `, its ${app.rounds.length} interview${app.rounds.length === 1 ? '' : 's'}` : ''} and its history? This cannot be undone.`}
          />
        </div>
      </SidePanel>
    </>
  );
}
