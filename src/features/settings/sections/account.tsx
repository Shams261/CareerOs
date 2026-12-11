import { Globe, Laptop, UserRound } from 'lucide-react';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { SidePanel } from '@/components/side-panel';
import { FeedbackOutlet } from '@/components/feedback-outlet';
import { nameAction } from '../name-action';
import { timezoneAction } from '@/features/account/actions';
import { ZoneField } from '@/components/zone-field';
import { zoneChoices, zoneLabel } from '@/lib/zones';
import { signOutOthersAction } from '@/features/auth/actions';
import { deviceLabel } from '@/lib/user-agent';
import { formatInTimeZone } from 'date-fns-tz';
import { SETTINGS_GROUP, SettingRow } from '../rows';
import type { SettingsView } from '../page-data';
import {
  AGENDA_HEAD,
  AGENDA_HEADING,
  MUTED,
  PLAIN_LIST,
  pillClass,
  ui,
} from '@/components/ui/classes';

/**
 * Account: the owner, the name Today greets (here since WI-141), the timezone (editable since
 * WI-153), sessions, and their panels.
 */
export function AccountGroup({ v }: { v: SettingsView }) {
  const { user, sessions } = v;
  return (
    <section
      id="account"
      className={SETTINGS_GROUP}
      aria-labelledby="account-heading"
    >
      <div className={AGENDA_HEAD} data-ui="agenda-head">
        <h2 id="account-heading" className={AGENDA_HEADING}>
          Account
        </h2>
      </div>
      <ul className={ui(PLAIN_LIST, 'look:m-0')}>
        <SettingRow
          source="job"
          icon={<UserRound size={22} />}
          label="Owner"
          title={user.email}
          context="Signed in with Google"
        />
        <SettingRow
          source="job"
          icon={<UserRound size={22} />}
          label="Name"
          title={user.name}
          context="What Silsila calls you on Home"
          panel="name"
        />
        <SettingRow
          source="job"
          icon={<Globe size={22} />}
          label="Timezone"
          title={zoneLabel(user.timezone)}
          context="Sets your days and the times of your reminders"
          panel="timezone"
        />
        <SettingRow
          source="job"
          icon={<Laptop size={22} />}
          label="Sessions"
          title={
            sessions.length === 1
              ? 'Signed in on this device only'
              : `Signed in on ${sessions.length} devices`
          }
          context="Where you are signed in, and sign out the others"
          panel="sessions"
        />
      </ul>
      {/* WI-164: a panel that closes on Save says what it saved here. */}
      <FeedbackOutlet channel="settings-account" className="mt-2" />
      <SidePanel id="name" title="Your name" variant="modal">
        <ActionForm
          action={nameAction}
          label="Your name"
          closeOnSuccess
          broadcast="settings-account"
        >
          <label>
            Name
            <input
              name="name"
              required
              maxLength={60}
              defaultValue={user.name}
              autoComplete="given-name"
            />
          </label>
          <Button className="mt-3">Save</Button>
        </ActionForm>
      </SidePanel>
      <SidePanel id="timezone" title="Your timezone" variant="modal">
        <ActionForm
          action={timezoneAction}
          label="Your timezone"
          closeOnSuccess
          broadcast="settings-account"
          previewTitle="What this changes"
        >
          <ZoneField zones={zoneChoices(user.timezone)} value={user.timezone} />
          <Button className="mt-3">Save</Button>
        </ActionForm>
      </SidePanel>
      <SidePanel id="sessions" title="Sessions">
        <ul className={ui(PLAIN_LIST, 'grid')}>
          {sessions.map((s) => (
            <li
              key={s.id}
              className="grid gap-0.5 border-t border-t-divider px-0 py-2.5 first:[border-top:0]"
            >
              <strong className="flex items-center gap-2">
                {deviceLabel(s.userAgent)}
                {s.current && (
                  <span className={pillClass('success')}>This device</span>
                )}
              </strong>
              <span className={ui(MUTED, 'text-[13px]')}>
                Last active{' '}
                {formatInTimeZone(s.lastSeenAt, user.timezone, 'd MMM, HH:mm')}{' '}
                · signed in{' '}
                {formatInTimeZone(s.createdAt, user.timezone, 'd MMM')}
              </span>
            </li>
          ))}
        </ul>
        {sessions.length > 1 && (
          <ActionForm
            action={signOutOthersAction}
            label="Sign out other devices"
            className="mt-4"
            // WI-164: the button leaves once the others are out, so the answer shows outside.
            broadcast="settings-account"
            closePanelOnSuccess
          >
            <Button variant="secondary">Sign out other devices</Button>
          </ActionForm>
        )}
      </SidePanel>
    </section>
  );
}
