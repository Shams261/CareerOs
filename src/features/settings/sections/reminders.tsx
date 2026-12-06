import { Bell } from 'lucide-react';
import { reminderAction } from '@/server/actions';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { SidePanel } from '@/components/side-panel';
import { PushControls } from '@/features/push/controls';
import { LearningReminderForm } from '@/features/learning/forms';
import { JobReminderForm } from '@/features/jobs/forms';
import { SETTINGS_GROUP, SettingRow } from '../rows';
import {
  RumiRemindersToggle,
  TurnOffReminder,
} from '@/features/reminders/toggle';
import { isOtherReminder, OTHER_REMINDERS } from '@/features/reminders/domain';
import { NudgeSettingsForm } from '@/features/nudges/forms';
import { nudgeContext } from '@/features/nudges/domain';
import { readLineLanguage } from '@/features/nudges/domain';
import { reminderContext } from '../domain';
import type { SettingsView } from '../page-data';
import {
  AGENDA_HEAD,
  AGENDA_HEADING,
  CHECK,
  DSA_FORM,
  MUTED,
  PANEL_SECTION,
  PLAIN_LIST,
  STATUS_LINE,
  ui,
} from '@/components/ui/classes';
import { cn } from '@/lib/utils';

/**
 * Reminders: this device, Rumi's reminders, Study nudges and the four reminders with a panel,
 * then any other reminder that is still switched on, with its own Turn off (WI-152).
 */
export function RemindersGroup({ v }: { v: SettingsView }) {
  const {
    today,
    push,
    devices,
    routineCategories,
    ai,
    agent,
    lines,
    nudges,
    nudgesPaused,
    pref,
    revisionPref,
    followUpPref,
    interviewPref,
    sent,
  } = v;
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
        {/* WI-150: told before, and called out after. */}
        <SettingRow
          source="notification"
          icon={<Bell size={22} />}
          label="Rumi’s reminders"
          title="The day’s plan an hour before the first goal, 30 minutes before each goal, and 10 minutes after a start that passed"
          context={`${v.user.rumiReminders ? 'On' : 'Off'} · with your streak and a quotation${sent(['STUDY_MORNING', 'UPCOMING_BLOCK', 'STUDY_BLOCK'])}`}
          control={<RumiRemindersToggle on={v.user.rumiReminders} />}
        />
        <SettingRow
          source="notification"
          icon={<Bell size={22} />}
          label="Study nudges"
          title="A morning plan, a start nudge and an evening check-in"
          context={`${nudgeContext(nudges)}${nudgesPaused ? ' · Paused' : ''}${sent(['STUDY_MORNING', 'STUDY_MIDDAY', 'STUDY_EVENING', 'STUDY_BLOCK'])}`}
          panel="reminder-study"
        />
        <SettingRow
          source="notification"
          icon={<Bell size={22} />}
          label="Daily"
          title="Remind me to review my day"
          context={`${reminderContext(pref, { time: '21:30' })}${sent(['DAILY_PROGRESS'])}`}
          panel="reminder-daily"
        />
        <SettingRow
          source="notification"
          icon={<Bell size={22} />}
          label="Revision"
          title="Roadmap items and topics due for revision"
          context={`${reminderContext(revisionPref, { time: '18:00' })}${sent(['TECHNICAL_REVIEW', 'DSA_REVISION'])}`}
          panel="reminder-revision"
        />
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
        {/* WI-152: a reminder from an earlier release that is still switched on can fire, so
            it is listed with its own way to turn it off. */}
        {v.otherReminders.filter(isOtherReminder).map((type) => (
          <SettingRow
            key={type}
            source="notification"
            icon={<Bell size={22} />}
            label={OTHER_REMINDERS[type].label}
            title={OTHER_REMINDERS[type].title}
            context={`On${sent([type])}`}
            control={
              <TurnOffReminder
                type={type}
                label={OTHER_REMINDERS[type].label}
              />
            }
          />
        ))}
      </ul>
      <SidePanel id="reminder-study" title="Study nudges">
        <p className={STATUS_LINE}>
          <span>
            Off by default · a morning line and an evening check-in, four hours
            apart, plus one start nudge a day · never during a focus session ·
            the lock screen never names a task
          </span>
        </p>
        <NudgeSettingsForm
          setting={nudges}
          categories={routineCategories.map((r) => r.category)}
          today={today}
          rumi={
            ai.configured
              ? {
                  language: readLineLanguage(agent.lineLanguage),
                  stats: lines,
                }
              : null
          }
        />
        <div className={PANEL_SECTION} data-ui="panel-section">
          <h3>This device</h3>
          {push ? (
            <PushControls publicKey={push.publicKey} devices={devices} />
          ) : (
            <p className={MUTED}>
              Push is not configured on this server. Nudges appear on Today.
            </p>
          )}
          <p className={STATUS_LINE}>
            <span>
              Without notifications, nudges stay on Today · iPhone needs Silsila
              on the Home Screen (iOS 16.4+)
            </span>
          </p>
        </div>
      </SidePanel>
      <SidePanel id="reminder-daily" title="Daily reminder">
        <ActionForm
          action={reminderAction}
          label="Daily reminder"
          className={DSA_FORM}
          closeOnSuccess
        >
          <label className={CHECK} data-ui="check">
            <input
              type="checkbox"
              name="enabled"
              defaultChecked={pref?.enabled ?? false}
            />
            Remind me to review my day
          </label>
          <label>
            Time
            <input
              required
              type="time"
              name="preferredTime"
              defaultValue={pref?.preferredTime ?? '21:30'}
            />
          </label>
          <Button>Save</Button>
        </ActionForm>
      </SidePanel>
      <SidePanel id="reminder-revision" title="Revision reminder">
        <LearningReminderForm pref={revisionPref} />
      </SidePanel>
      <SidePanel id="reminder-jobs" title="Job reminders">
        <JobReminderForm followUp={followUpPref} interview={interviewPref} />
      </SidePanel>
    </section>
  );
}
