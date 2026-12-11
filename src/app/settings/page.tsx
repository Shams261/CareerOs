import { owner } from '@/server/db';
import { GoogleCalendarPanel } from '@/features/calendar/panel';
import { SettingsIndex } from '@/features/settings/index-nav';
import { HashScroll } from '@/features/settings/hash-scroll';
import { SETTINGS_GROUP } from '@/features/settings/rows';
import { settingsPage } from '@/features/settings/page-data';
import { SettingsHead } from '@/features/settings/sections/head';
import { SetupSteps } from '@/features/settings/sections/setup';
import { RemindersGroup } from '@/features/settings/sections/reminders';
import { AreasGroup } from '@/features/settings/sections/areas';
import { AppearanceGroup } from '@/features/settings/sections/appearance';
import { AccountGroup } from '@/features/settings/sections/account';
import { DataGroup } from '@/features/settings/sections/data';
import { RumiGroup } from '@/features/settings/sections/rumi';
import { AGENT_NAME } from '@/features/agent/constants';
export const metadata = { title: 'Settings' };

// WI-141: the owner first, then what reminds, Rumi and AI together, the calendar, the look and
// the data.
const groups = [
  { id: 'account', label: 'Account' },
  { id: 'reminders', label: 'Reminders' },
  // WI-153: Practice and Jobs are optional.
  { id: 'areas', label: 'Areas' },
  { id: 'rumi', label: `${AGENT_NAME} and AI` },
  { id: 'calendar', label: 'Calendar' },
  { id: 'appearance', label: 'Appearance' },
  { id: 'data', label: 'Data' },
];

/** Settings as rows (WI-025): one record line, then the groups, read from one loader (WI-127). */
export default async function Settings({
  searchParams,
}: {
  searchParams: Promise<{ google?: string; reason?: string }>;
}) {
  const user = await owner();
  const v = await settingsPage(user, await searchParams, new Date());
  return (
    <>
      <HashScroll />
      <SettingsHead v={v} />
      {/* The index beside the groups; below 1101px it is a pill row above them. */}
      <div className="mt-[var(--space-6)] grid grid-cols-[168px_minmax(0,1fr)] items-start gap-x-10 gap-y-2 max-[1101px]:grid-cols-[minmax(0,1fr)] max-[1101px]:gap-4">
        <SettingsIndex sections={groups} />
        <div className="min-w-0">
          {v.remaining.length > 0 && <SetupSteps v={v} />}
          <AccountGroup v={v} />
          <RemindersGroup v={v} />
          <AreasGroup v={v} />
          <RumiGroup v={v} />
          <section
            id="calendar"
            className={SETTINGS_GROUP}
            aria-labelledby="google-heading"
          >
            <GoogleCalendarPanel user={user} flash={v.flash} />
          </section>
          <AppearanceGroup v={v} />
          <DataGroup v={v} />
        </div>
      </div>
    </>
  );
}
