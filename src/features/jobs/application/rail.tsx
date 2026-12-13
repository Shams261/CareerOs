import { ConfirmDelete } from '@/components/confirm-delete';
import { deleteApplicationAction } from '@/features/deletes/actions';
import { ResourceLink } from '@/components/resource-link';
import { Disclosure } from '@/components/disclosure';
import { PanelButton, SidePanel } from '@/components/side-panel';
import { DetailsForm } from '@/features/jobs/forms';
import { RAIL_HEAD, RAIL_HEADING } from '../classes';
import type { ApplicationView } from '../page-data';
import { buttonProps } from '@/components/ui/button-class';
import {
  LEARNING_NOTES,
  MUTED,
  PANEL_DANGER,
  ui,
} from '@/components/ui/classes';

/** Details and the edit panel; Prepare is on the next interview only (WI-161, decision 6). */
export function ApplicationRail({ v }: { v: ApplicationView }) {
  const { app, details } = v;
  return (
    <>
      {/* One Details card (WI-096): only the lines that exist, Edit opens the panel. */}
      {/* Light: the next step is the page's one poster card (WI-170 review). */}
      <section
        className="mb-6 rounded-lg border border-border bg-surface p-6 [box-shadow:var(--shadow-sm)] phone:p-[18px]"
        aria-labelledby="details-heading"
      >
        <div className={RAIL_HEAD}>
          <h2 id="details-heading" className={RAIL_HEADING}>
            Details
          </h2>
          <PanelButton
            panel="details"
            {...buttonProps({ variant: 'link' }, 'phone:min-h-11')}
          >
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
