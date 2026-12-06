import { Button } from '@/components/ui/button';
import { UtilityMenu } from '@/components/utility-menu';
import { signOutAction } from '@/features/auth/actions';
import { settingsSummary } from '../domain';
import type { SettingsView } from '../page-data';
import {
  TODAY_HEAD,
  TODAY_HEAD_ROW,
  TODAY_SUMMARY,
  TODAY_TITLE,
} from '@/components/ui/classes';

/** The title, Sign out and the one record line (WI-025). */
export function SettingsHead({ v }: { v: SettingsView }) {
  const { user, now, theme, devices, calendar } = v;
  return (
    <header className={TODAY_HEAD} data-ui="today-head">
      <div className={TODAY_HEAD_ROW}>
        <div className={TODAY_TITLE}>
          <h1>Settings</h1>
        </div>
        <UtilityMenu>
          <form action={signOutAction}>
            <Button variant="secondary">Sign out</Button>
          </form>
        </UtilityMenu>
      </div>
      <p className={TODAY_SUMMARY} data-ui="today-summary">
        {settingsSummary({
          email: user.email,
          timezone: user.timezone,
          theme,
          devices,
          calendar: calendar
            ? {
                status: calendar.status,
                lastSync: calendar.lastSuccessfulSyncAt,
              }
            : null,
          now,
        })}
      </p>
    </header>
  );
}
