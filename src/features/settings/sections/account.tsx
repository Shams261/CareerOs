import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { SidePanel, PanelButton } from '@/components/side-panel';
import { FeedbackOutlet } from '@/components/feedback-outlet';
import { nameAction } from '../name-action';
import { timezoneAction } from '@/features/account/actions';
import { ZoneField } from '@/components/zone-field';
import { zoneChoices, zoneLabel } from '@/lib/zones';
import { signOutAction, signOutOthersAction } from '@/features/auth/actions';
import { deviceLabel } from '@/lib/user-agent';
import { formatInTimeZone } from 'date-fns-tz';
import { Row, ROW_BTN, SettingsGroup } from '@/components/settings-rows';
import { clockTime } from '@/lib/time';
import { plural } from '@/lib/copy';
import type { SettingsView } from '../page-data';
import { MUTED, PLAIN_LIST, pillClass, ui } from '@/components/ui/classes';

/**
 * You (Account until WI-165): the name Home greets, the timezone with the time there now, and
 * where the owner is signed in. The Owner and Sessions rows are one row; Sign out is a row on a
 * phone, where the sidebar that holds it is not shown.
 */
export function AccountGroup({ v }: { v: SettingsView }) {
  const { user, sessions, now } = v;
  return (
    <SettingsGroup
      id="account"
      title="You"
      after={
        <>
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
              <ZoneField
                zones={zoneChoices(user.timezone)}
                value={user.timezone}
              />
              <Button className="mt-3">Save</Button>
            </ActionForm>
          </SidePanel>
          <SidePanel id="sessions" title="Devices">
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
                    {formatInTimeZone(
                      s.lastSeenAt,
                      user.timezone,
                      'd MMM, h:mm a',
                    )}{' '}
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
        </>
      }
    >
      <Row name="Name" fact={user.name}>
        <PanelButton
          panel="name"
          aria-label="Change your name"
          data-ui="button"
          className={ROW_BTN}
        >
          Change
        </PanelButton>
      </Row>
      <Row
        name="Timezone"
        fact={`${zoneLabel(user.timezone)} · ${clockTime(now, user.timezone)} now`}
      >
        <PanelButton
          panel="timezone"
          aria-label="Change your timezone"
          data-ui="button"
          className={ROW_BTN}
        >
          Change
        </PanelButton>
      </Row>
      <Row
        name="Signed in"
        fact={`${user.email} · Google · ${plural(sessions.length, 'device')}`}
      >
        <PanelButton
          panel="sessions"
          aria-label="Devices you are signed in on"
          data-ui="button"
          className={ROW_BTN}
        >
          Devices
        </PanelButton>
      </Row>
      <Row name="Sign out" className="min-[701px]:hidden">
        <form action={signOutAction}>
          <Button variant="secondary" size="small">
            Sign out
          </Button>
        </form>
      </Row>
    </SettingsGroup>
  );
}
