import { FeedbackOutlet } from '@/components/feedback-outlet';
import { PanelButton, SidePanel } from '@/components/side-panel';
import { followUpVersion, ownerLabel } from '@/features/jobs/domain';
import { FollowUpDoneForm, FollowUpForm } from '@/features/jobs/forms';
import { NextActionBox } from '@/features/jobs/next-action';
import { MoreMenu } from '@/components/more-menu';
import { randomUUID } from 'node:crypto';
import type { ApplicationView } from '../page-data';
import {
  ATTENTION_LABEL,
  MENU_ITEM,
  PANEL_SECTION,
  ui,
} from '@/components/ui/classes';
import { buttonProps } from '@/components/ui/button-class';

// The next action as one strip, no card around it: the words, then what to press; a phone
// stacks them. Teal when calm, amber when due today or overdue.
const STRIP =
  'm-0 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 rounded-md px-4 py-3.5 phone:grid-cols-[minmax(0,1fr)]';
const CONTEXT = 'text-[14px] text-ink-2';
// The buttons sit in the strip's own line, whatever forms wrap them.
const ACTIONS =
  'flex flex-wrap items-center justify-end gap-x-3.5 gap-y-1 phone:justify-start [&_[data-ui~=actions]]:contents [&_fieldset]:contents [&_form]:contents';

/** The next action strip with its panel (WI-096). */
export function NextMove({ v }: { v: ApplicationView }) {
  const { app, follow, open, primary, hasAction, moveContext } = v;
  return (
    <section aria-label="Next action" className="mx-0 mt-0 mb-5">
      <div
        className={`${STRIP} ${['overdue', 'today'].includes(follow.state) ? 'bg-warning-soft' : 'bg-primary-soft'}`}
      >
        <div className="grid min-w-0 gap-0.5">
          {/* The label in the secondary ink: meta grey is too faint on the tint (WI-052, axe). */}
          <span className={ui(ATTENTION_LABEL, 'block text-ink-2')}>
            Next action
          </span>
          <strong className="text-[17px]">
            {hasAction
              ? (app.nextAction ?? 'Follow up')
              : open
                ? 'Nothing set yet'
                : 'Closed application'}
          </strong>
          {hasAction && <small className={CONTEXT}>{moveContext}</small>}
          {!hasAction && open && (
            <small className={CONTEXT}>{ownerLabel(app.actionOwner)}</small>
          )}
        </div>
        {open && (
          <div className={ACTIONS}>
            {hasAction && (
              <NextActionBox
                id={app.id}
                requestId={randomUUID()}
                version={followUpVersion(app)}
                title={app.nextAction ?? 'Follow up'}
                primary={primary === 'mark-done'}
              />
            )}
            {hasAction ? (
              <MoreMenu label="More for the next action">
                <PanelButton
                  panel="next-action"
                  focus="done"
                  className={MENU_ITEM}
                >
                  Done with a note
                </PanelButton>
                <PanelButton
                  panel="next-action"
                  focus="edit"
                  className={MENU_ITEM}
                >
                  Edit next action
                </PanelButton>
              </MoreMenu>
            ) : (
              <PanelButton
                panel="next-action"
                focus="edit"
                {...buttonProps(
                  primary === 'set-next-action' ? {} : { variant: 'link' },
                )}
              >
                Set next action
              </PanelButton>
            )}
          </div>
        )}
      </div>
      <FeedbackOutlet channel="next-action" className="mt-3" />
      <SidePanel id="next-action" title="Next action">
        {hasAction && (
          <div className={PANEL_SECTION} data-ui="panel-section">
            <h3 data-panel-focus="done" tabIndex={-1}>
              Done with a note
            </h3>
            <FollowUpDoneForm app={app} />
          </div>
        )}
        <div className={PANEL_SECTION} data-ui="panel-section">
          <h3 data-panel-focus="edit" tabIndex={-1}>
            {hasAction ? 'Edit next action' : 'Set next action'}
          </h3>
          <FollowUpForm app={app} />
        </div>
      </SidePanel>
    </section>
  );
}
