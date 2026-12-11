import { owner } from '@/server/db';
import { GoogleCalendarPanel } from '@/features/calendar/panel';
import { HashScroll } from '@/features/settings/hash-scroll';
import { settingsPage } from '@/features/settings/page-data';
import { RemindersGroup } from '@/features/settings/sections/reminders';
import { AreasGroup } from '@/features/settings/sections/areas';
import { AppearanceGroup } from '@/features/settings/sections/appearance';
import { AccountGroup } from '@/features/settings/sections/account';
import { DataGroup } from '@/features/settings/sections/data';
import { RumiGroup } from '@/features/settings/sections/rumi';
import { BAR_TITLE } from '@/components/bar-title';
export const metadata = { title: 'Settings' };

/**
 * Settings (WI-025; redrawn in WI-165 on the owner's decisions of 2026-12-11). The title is in
 * the header's band like every other page; the groups come in the order they are changed
 * (what rings, Rumi, the areas, the look, the calendar, the owner, the data), each a small
 * heading over one card of rows. The summary line, the More menu, the index and the setup card
 * are gone: the page is short enough to read from the top. Read from one loader (WI-127).
 */
export default async function Settings({
  searchParams,
}: {
  searchParams: Promise<{ google?: string; reason?: string }>;
}) {
  const user = await owner();
  const v = await settingsPage(user, await searchParams, new Date());
  return (
    <div className="max-w-[888px] pb-6 phone:pb-24">
      <HashScroll />
      <header className={BAR_TITLE}>
        <h1 className="m-0 font-display text-[32px] leading-none font-semibold tracking-[-0.01em] phone:text-[28px]">
          Settings
        </h1>
      </header>
      <RemindersGroup v={v} />
      <RumiGroup v={v} />
      <AreasGroup v={v} />
      <AppearanceGroup v={v} />
      <GoogleCalendarPanel user={user} flash={v.flash} />
      <AccountGroup v={v} />
      <DataGroup v={v} />
    </div>
  );
}
