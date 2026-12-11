import { Bell } from 'lucide-react';
import { SidePanel, PanelButton } from '@/components/side-panel';
import { buttonProps } from '@/components/ui/button-class';
import { PushControls } from '@/features/push/controls';
import { JobReminderForm } from '@/features/jobs/forms';
import { SETTINGS_GROUP, SettingRow } from '../rows';
import {
  ReminderToggle,
  RevisionTimeForm,
  RevisionToggle,
} from '@/features/reminders/toggle';
import { reminderContext } from '../domain';
import { OwnReminders } from '@/features/notifications/own-reminders';
import { FeedbackOutlet } from '@/components/feedback-outlet';
import type { SettingsView } from '../page-data';
import {
  AGENDA_HEAD,
  AGENDA_HEADING,
  MUTED,
  PLAIN_LIST,
  STATUS_LINE,
  ui,
} from '@/components/ui/classes';

/** The three of Rumi's moments, in the order Settings lists them (WI-153). */
const MOMENTS = [
  {
    which: 'plan',
    field: 'remindPlan',
    label: 'Plan',
    title: 'The day’s plan, an hour before the first goal',
    types: ['STUDY_MORNING'],
  },
  {
    which: 'goal',
    field: 'remindGoal',
    label: 'Goal',
    title:
      '30 minutes before a goal, and 10 minutes after a start with nothing begun',
    types: ['UPCOMING_BLOCK', 'STUDY_BLOCK'],
  },
  {
    which: 'wrap',
    field: 'remindWrap',
    label: 'Wrap',
    title: 'From 21:00, when something planned today has nothing recorded',
    types: ['STUDY_EVENING'],
  },
] as const;

/**
 * Reminders (WI-153): this device, then four reminders, each with its own switch: Plan, Goal,
 * Wrap and Revision (its time behind its row). Jobs' two follow, only while Jobs is on.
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
  } = v;
  const revisionOn =
    !!revisionPref?.enabled || (user.practiceOn && !!dsaRevisionPref?.enabled);
  const revisionTime =
    revisionPref?.preferredTime ?? dsaRevisionPref?.preferredTime ?? '18:00';
  return (
    <section
      id="reminders"
      className={SETTINGS_GROUP}
      aria-labelledby="notifications-heading"
    >
      <div className={AGENDA_HEAD} data-ui="agenda-head">
        <h2 id="notifications-heading" className={AGENDA_HEADING}>
          Reminders
        </h2>
        <span className={MUTED}>
          {devices
            ? `${devices} device${devices === 1 ? '' : 's'} enabled`
            : 'No device enabled yet'}
        </span>
      </div>
      <div className="mx-0 mt-1 mb-3 text-[14px] [&_[data-ui~=actions]]:mt-2">
        {push ? (
          <PushControls publicKey={push.publicKey} devices={devices} />
        ) : (
          <p className={STATUS_LINE}>
            <span>
              Push is not configured on this server; reminders stay on Today.
            </span>
          </p>
        )}
      </div>
      <ul className={ui(PLAIN_LIST, 'look:m-0')}>
        {MOMENTS.map((m) => (
          <SettingRow
            key={m.which}
            source="notification"
            icon={<Bell size={22} />}
            label={m.label}
            title={m.title}
            context={`${user[m.field] ? 'On' : 'Off'}${sent([...m.types])}`}
            control={
              <ReminderToggle
                which={m.which}
                label={m.label}
                on={user[m.field]}
              />
            }
          />
        ))}
        <SettingRow
          source="notification"
          icon={<Bell size={22} />}
          label="Revision"
          title={
            user.practiceOn
              ? 'Once a day, when roadmap items or Practice problems are due'
              : 'Once a day, when roadmap items are due'
          }
          context={`${revisionTime} · ${revisionOn ? 'On' : 'Off'}${sent(['TECHNICAL_REVIEW', 'DSA_REVISION'])}`}
          control={
            <>
              <RevisionToggle on={revisionOn} />
              <PanelButton
                panel="reminder-revision"
                aria-label="Revision time"
                {...buttonProps({ variant: 'secondary', size: 'small' })}
              >
                Time
              </PanelButton>
            </>
          }
        />
        {/* WI-162 (Part 8, D3, D10): the fifth, the reminders the owner asks Rumi for. */}
        <SettingRow
          source="notification"
          icon={<Bell size={22} />}
          label="Yours"
          title="Your reminders: the ones you ask Rumi for, even in quiet hours"
          // WI-164: off, the waiting ones stay listed and none of them rings.
          context={`${user.remindOwn ? 'On' : 'Off'}${ownReminders.length ? ` · ${ownReminders.length} waiting${user.remindOwn ? '' : ', none will ring'}` : ''}${sent(['REMINDER'])}`}
          control={
            <ReminderToggle
              which="own"
              label="Your reminders"
              on={user.remindOwn}
            />
          }
        />
        {user.jobsOn && (
          <>
            <SettingRow
              source="notification"
              icon={<Bell size={22} />}
              label="Job follow-up"
              title="Follow-ups on their planned date"
              context={`${reminderContext(followUpPref, { time: '09:00' })}${sent(['JOB_FOLLOW_UP'])}`}
              panel="reminder-jobs"
              focus="follow-up"
            />
            <SettingRow
              source="notification"
              icon={<Bell size={22} />}
              label="Interview"
              title="About 24 hours before, and shortly before"
              context={`${reminderContext(interviewPref, { offset: 60 })}${sent(['INTERVIEW'])}`}
              panel="reminder-jobs"
              focus="interview"
            />
          </>
        )}
      </ul>
      <OwnReminders rows={ownReminders} className="mt-2" />
      <FeedbackOutlet channel="own-reminders" className="mt-2" />
      {/* WI-164: a panel that closes on Save says what it saved here. */}
      <FeedbackOutlet channel="settings-reminders" className="mt-2" />
      <SidePanel id="reminder-revision" title="Revision time">
        <RevisionTimeForm time={revisionTime} />
      </SidePanel>
      {user.jobsOn && (
        <SidePanel id="reminder-jobs" title="Job reminders">
          <JobReminderForm followUp={followUpPref} interview={interviewPref} />
        </SidePanel>
      )}
    </section>
  );
}
