import { SidePanel, PanelButton } from '@/components/side-panel';
import { clockOf } from '@/lib/time-input';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { TimeField } from '@/components/time-field';
import { SwitchButton } from '@/components/ui/switch';
import { PushControls } from '@/features/push/controls';
import { JobReminderForm } from '@/features/jobs/forms';
import { jobReminderSwitchAction } from '@/features/jobs/actions';
import { Row, ROW_BTN, SettingsGroup } from '@/components/settings-rows';
import {
  ReminderToggle,
  RevisionTimeForm,
  RevisionToggle,
} from '@/features/reminders/toggle';
import { quietHoursAction } from '@/features/reminders/actions';
import { leadWords } from '../domain';
import { OwnReminders } from '@/features/notifications/own-reminders';
import { FeedbackOutlet } from '@/components/feedback-outlet';
import type { SettingsView } from '../page-data';
import { DSA_FORM } from '@/components/ui/classes';
import { plural } from '@/lib/copy';

/** The three of Rumi's moments, in the order Settings lists them (WI-153). */
const MOMENTS = [
  {
    which: 'plan',
    field: 'remindPlan',
    label: 'Plan',
    fact: 'An hour before the first goal',
  },
  {
    which: 'goal',
    field: 'remindGoal',
    label: 'Goal',
    fact: '30 minutes before a goal, and 10 minutes after a start with nothing begun',
  },
  {
    which: 'wrap',
    field: 'remindWrap',
    label: 'Wrap',
    fact: 'From 9:00 PM, when something planned today has nothing recorded',
  },
] as const;

/**
 * Reminders (WI-153; redrawn in WI-165): what still rings today as one line, this device,
 * then each reminder as a row with its rule and one switch. A time that can be set is a link
 * in the rule. Quiet hours have their row; Jobs' two show only while Jobs is on.
 */
export function RemindersGroup({ v }: { v: SettingsView }) {
  const {
    user,
    push,
    devices,
    revisionPref,
    dsaRevisionPref,
    followUpPref,
    interviewPref,
    sent,
    ownReminders,
    quiet,
    rings,
  } = v;
  const revisionOn =
    !!revisionPref?.enabled || (user.practiceOn && !!dsaRevisionPref?.enabled);
  const revisionTime =
    revisionPref?.preferredTime ?? dsaRevisionPref?.preferredTime ?? '18:00';
  const last = sent([
    'STUDY_MORNING',
    'UPCOMING_BLOCK',
    'STUDY_BLOCK',
    'STUDY_EVENING',
    'TECHNICAL_REVIEW',
    'DSA_REVISION',
    'REMINDER',
    'JOB_FOLLOW_UP',
    'INTERVIEW',
  ]);
  return (
    <SettingsGroup
      id="reminders"
      title="Reminders"
      fact={`${devices ? plural(devices, 'device') : 'No device yet'}${last}`}
      after={
        <>
          <OwnReminders rows={ownReminders} className="mt-2" />
          <FeedbackOutlet channel="own-reminders" className="mt-2" />
          <FeedbackOutlet channel="settings-reminders" className="mt-2" />
          <SidePanel id="reminder-revision" title="Revision time">
            <RevisionTimeForm time={revisionTime} />
          </SidePanel>
          <SidePanel id="quiet-hours" title="Quiet hours">
            <ActionForm
              action={quietHoursAction}
              label="Quiet hours"
              className={DSA_FORM}
              closeOnSuccess
              broadcast="settings-reminders"
            >
              <label>
                From
                <TimeField
                  name="quietStart"
                  required
                  defaultValue={quiet.start}
                />
              </label>
              <label>
                To
                <TimeField name="quietEnd" required defaultValue={quiet.end} />
              </label>
              <Button>Save</Button>
            </ActionForm>
          </SidePanel>
          {user.jobsOn && (
            <SidePanel id="reminder-jobs" title="Job reminder times">
              <JobReminderForm
                followUp={followUpPref}
                interview={interviewPref}
              />
            </SidePanel>
          )}
        </>
      }
    >
      <Row name="Today" fact={rings} />
      {push ? (
        <PushControls publicKey={push.publicKey} />
      ) : (
        <Row
          name="This device"
          fact="Notifications are not set up on this server; reminders wait in the bell."
        />
      )}
      {MOMENTS.map((m) => (
        <Row key={m.which} name={m.label} fact={m.fact}>
          <ReminderToggle which={m.which} label={m.label} on={user[m.field]} />
        </Row>
      ))}
      <Row
        name="Revision"
        fact={
          <>
            Once a day, when something is due, at{' '}
            <PanelButton
              panel="reminder-revision"
              data-fact-link
              aria-label={`Revision time: ${clockOf(revisionTime)}. Change`}
            >
              {clockOf(revisionTime)}
            </PanelButton>
          </>
        }
      >
        <RevisionToggle on={revisionOn} />
      </Row>
      <Row
        name="Yours"
        fact={
          user.remindOwn
            ? `The ones you ask Rumi for, even in quiet hours${ownReminders.length ? ` · ${ownReminders.length} waiting` : ''}`
            : `Off: none of yours rings${ownReminders.length ? ` · ${ownReminders.length} waiting in the list below` : ''}`
        }
      >
        <ReminderToggle
          which="own"
          label="Your reminders"
          on={user.remindOwn}
        />
      </Row>
      <Row
        name="Quiet hours"
        fact={`${clockOf(quiet.start)} to ${clockOf(quiet.end)} · only your own reminders ring; the rest wait in the bell`}
      >
        <PanelButton
          panel="quiet-hours"
          aria-label="Change quiet hours"
          data-ui="button"
          className={ROW_BTN}
        >
          Change
        </PanelButton>
      </Row>
      {user.jobsOn && (
        <>
          <Row
            name="Job follow-up"
            fact={
              <>
                On a next step&apos;s date, at{' '}
                <PanelButton
                  panel="reminder-jobs"
                  focus="follow-up"
                  data-fact-link
                  aria-label={`Job follow-up time: ${clockOf(followUpPref?.preferredTime ?? '09:00')}. Change`}
                >
                  {clockOf(followUpPref?.preferredTime ?? '09:00')}
                </PanelButton>
              </>
            }
          >
            <ActionForm
              action={jobReminderSwitchAction}
              label="Job follow-up"
              toast
              quiet
            >
              <input type="hidden" name="which" value="follow-up" />
              <input
                type="hidden"
                name="on"
                value={followUpPref?.enabled ? '0' : '1'}
              />
              <SwitchButton
                on={!!followUpPref?.enabled}
                label="Job follow-up reminder"
              />
            </ActionForm>
          </Row>
          <Row
            name="Interview"
            fact={
              <>
                About 24 hours before, and{' '}
                <PanelButton
                  panel="reminder-jobs"
                  focus="interview"
                  data-fact-link
                  aria-label={`Interview reminder: ${leadWords(interviewPref?.offsetMinutes ?? 60)} before. Change`}
                >
                  {leadWords(interviewPref?.offsetMinutes ?? 60)}
                </PanelButton>{' '}
                before
              </>
            }
          >
            <ActionForm
              action={jobReminderSwitchAction}
              label="Interview"
              toast
              quiet
            >
              <input type="hidden" name="which" value="interview" />
              <input
                type="hidden"
                name="on"
                value={interviewPref?.enabled ? '0' : '1'}
              />
              <SwitchButton
                on={!!interviewPref?.enabled}
                label="Interview reminder"
              />
            </ActionForm>
          </Row>
        </>
      )}
    </SettingsGroup>
  );
}
