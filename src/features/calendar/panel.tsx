import { formatDistance } from 'date-fns';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { SidePanel, PanelButton } from '@/components/side-panel';
import { Row, SettingsGroup } from '@/components/settings-rows';
import { MoreMenu } from '@/components/more-menu';
import { FeedbackOutlet } from '@/components/feedback-outlet';
import { plural } from '@/lib/copy';
import { DisconnectForm } from './disconnect-form';
import type { ScheduleUser } from '@/server/lock';
import { calendarConfig } from '@/lib/env';
import {
  categoriesAction,
  connectCalendarAction,
  resolveConflictAction,
  syncNowAction,
} from './actions';
import { calendarOverview } from './service';
import { calendarErrorMessage } from './errors';
import { blockSyncView, snapshotLabel, type Snapshot } from './domain';
import { categoryKey } from '@/lib/categories';
import { categoryGroup } from '@/lib/categories';
import { ArrowRight } from 'lucide-react';
import { blockCategories, syncWindowBlocks } from './reads';
import { linkProps } from '@/components/ui/button-class';
import {
  ACTIONS,
  CHECK,
  DSA_FORM,
  FORM_MESSAGE,
  FORM_SUCCESS,
  LEARNING_HISTORY,
  MENU_ITEM,
  MENU_ITEM_DANGER,
  ui,
} from '@/components/ui/classes';
import { cn } from '@/lib/utils';

const statusText = {
  DISCONNECTED: 'Disconnected',
  CONNECTED: 'Connected',
  REAUTH_REQUIRED: 'Reconnect required',
  ERROR: 'Needs attention',
} as const;

/** Google Calendar connection, health, conflicts and controls for /calendar. */
export async function GoogleCalendarPanel({
  user,
  flash,
}: {
  user: ScheduleUser;
  flash?: { google?: string; reason?: string };
}) {
  let configured = true;
  try {
    configured = !!calendarConfig();
  } catch {
    configured = false;
  }
  const { conn, conflicts } = await calendarOverview(user);
  const now = new Date();
  // WI-164: a notice in the address is believed only when the connection agrees with it, so a
  // typed or bookmarked `?google=connected` never says so while nothing is connected.
  const linked = !!conn && conn.status !== 'DISCONNECTED';
  const said = flash?.google;
  const agrees =
    said === 'connected' ||
    said === 'resolved_local' ||
    said === 'resolved_remote'
      ? linked
      : said === 'disconnected' || said === 'removed'
        ? !linked
        : true;
  const notice = !agrees
    ? null
    : flash?.google === 'connected'
      ? 'Google Calendar connected. The first sync is running in the background.'
      : flash?.google === 'disconnected'
        ? 'Disconnected. Existing events stay in the Silsila Google calendar; your Silsila schedule is unchanged.'
        : flash?.google === 'removed'
          ? 'Disconnected and removed the Silsila Google calendar. Your Silsila schedule is unchanged.'
          : flash?.google === 'resolved_local'
            ? 'Kept the Silsila version and updated Google Calendar.'
            : flash?.google === 'resolved_remote'
              ? 'Applied the Google Calendar version to that day.'
              : flash?.google === 'error'
                ? calendarErrorMessage(flash.reason, 'exchange_failed')
                : null;
  if (!configured)
    return (
      <SettingsGroup id="calendar" title="Google Calendar">
        <Row name="Silsila calendar" fact="Not set up on this server" />
      </SettingsGroup>
    );
  const connected = conn && conn.status !== 'DISCONNECTED';
  const blocks = connected ? await syncWindowBlocks(user.id, now) : [];
  const views = blocks.map((b) =>
    blockSyncView(b, conn?.calendarId ?? null, conn?.excludedCategories ?? []),
  );
  const count = (v: string) => views.filter((x) => x === v).length;
  const pending = count('Pending'),
    errors = count('Error');
  const health = !connected
    ? null
    : conn.status === 'REAUTH_REQUIRED' || conn.status === 'ERROR'
      ? 'Error'
      : conflicts.length
        ? 'Conflict'
        : conn.lastSyncError || errors
          ? 'Error'
          : pending
            ? 'Pending changes'
            : 'Healthy';
  const categories = [
    ...new Set(
      (await blockCategories(user.id)).map((b) => categoryKey(b.category)),
    ),
  ].sort();
  const excluded = (conn?.excludedCategories ?? []).map(categoryKey);
  const noticeNode = notice && (
    <p
      role="status"
      className={flash?.google === 'error' ? FORM_MESSAGE : FORM_SUCCESS}
      data-ui={flash?.google === 'error' ? 'form-message' : 'form-success'}
    >
      {notice}
    </p>
  );
  if (!connected)
    return (
      <SettingsGroup id="calendar" title="Google Calendar" after={noticeNode}>
        <Row
          name={`${conn?.calendarName ?? 'Silsila'} calendar`}
          fact="Not connected · your goals with a time would show in their own calendar, and only that calendar is touched"
        >
          <form action={connectCalendarAction}>
            <Button
              variant="secondary"
              size="small"
              aria-label="Connect Google Calendar"
            >
              Connect
            </Button>
          </form>
        </Row>
      </SettingsGroup>
    );
  const lastSync = conn.lastSuccessfulSyncAt
    ? `synced ${formatDistance(conn.lastSuccessfulSyncAt, now, { addSuffix: true })}`
    : 'not synced yet';
  // WI-165: one row in the owner's words. What is waiting or wrong is said plainly; how the
  // updates travel ("instant updates with a scheduled fallback") is not the owner's concern.
  const state =
    conn.status !== 'CONNECTED'
      ? `${statusText[conn.status]} · ${conn.accountEmail ?? 'unknown account'}`
      : [
          'Connected',
          conn.accountEmail ?? 'unknown account',
          lastSync,
          health === 'Conflict'
            ? plural(conflicts.length, 'conflict')
            : health === 'Error'
              ? 'the last sync failed'
              : pending
                ? `${pending} waiting to sync`
                : '',
        ]
          .filter(Boolean)
          .join(' · ');
  const panels = (
    <>
      <SidePanel id="calendar-categories" title="What to sync">
        <ActionForm
          action={categoriesAction}
          label="Sync categories"
          className={DSA_FORM}
          closeOnSuccess
        >
          {/* WI-167 (T2-15): one box per group as the owner reads it ("Job search" is two
              kinds); ticked, it syncs every kind in the group. */}
          {groupCategories(categories).map(([group, kinds]) => (
            <label className={CHECK} data-ui="check" key={group}>
              {kinds.map((c) => (
                <input key={c} type="hidden" name="category" value={c} />
              ))}
              <input
                type="checkbox"
                name="sync"
                value={kinds.join('\n')}
                defaultChecked={kinds.some((c) => !excluded.includes(c))}
              />
              {group}
            </label>
          ))}
          <Button>Save categories</Button>
        </ActionForm>
      </SidePanel>
      <SidePanel id="calendar-disconnect" title="Disconnect Google Calendar">
        <DisconnectForm calendarName={conn.calendarName ?? 'Silsila'} />
      </SidePanel>
      <>
        {conflicts.length > 0 && (
          <div className="mt-4" aria-label="Sync conflicts">
            <h3>Sync conflicts · {conflicts.length}</h3>
            {conflicts.map((c) => (
              <article className={LEARNING_HISTORY} key={c.id}>
                <h4>{c.timeBlock.title}</h4>
                <p>
                  <strong>Silsila:</strong>{' '}
                  {snapshotLabel(c.localSnapshot as Snapshot, user.timezone)}
                </p>
                <p>
                  <strong>Google:</strong>{' '}
                  {snapshotLabel(c.remoteSnapshot as Snapshot, user.timezone)}
                </p>
                <div className={ACTIONS} data-ui="actions">
                  {(['local', 'remote'] as const).map((choice) => (
                    <ActionForm
                      key={choice}
                      action={resolveConflictAction}
                      label={`${choice === 'local' ? 'Keep Silsila' : 'Use Google Calendar'} for ${c.timeBlock.title}`}
                    >
                      <input type="hidden" name="id" value={c.id} />
                      <input type="hidden" name="choice" value={choice} />
                      <Button
                        variant={choice === 'remote' ? 'secondary' : 'primary'}
                      >
                        {choice === 'local'
                          ? 'Keep Silsila'
                          : 'Use Google Calendar'}
                      </Button>
                    </ActionForm>
                  ))}
                </div>
              </article>
            ))}
          </div>
        )}
      </>
    </>
  );
  return (
    <SettingsGroup
      id="calendar"
      title="Google Calendar"
      after={
        <>
          {noticeNode}
          <FeedbackOutlet channel="settings-calendar" className="mt-2" />
          {conn.lastSyncError && (
            <p role="alert" className={FORM_MESSAGE} data-ui="form-message">
              Sync failed:{' '}
              {calendarErrorMessage(conn.lastSyncError, 'unexpected')}
            </p>
          )}
          {panels}
        </>
      }
    >
      <Row
        name={`${conn.calendarName ?? 'Silsila'} calendar`}
        fact={state}
        wide
      >
        {conn.status === 'CONNECTED' ? (
          <ActionForm action={syncNowAction} broadcast="settings-calendar">
            <Button variant="secondary" size="small">
              Sync now
            </Button>
          </ActionForm>
        ) : (
          <form action={connectCalendarAction}>
            <Button variant="secondary" size="small">
              Reconnect
            </Button>
          </form>
        )}
        <MoreMenu label="More for Google Calendar">
          <PanelButton panel="calendar-categories" className={MENU_ITEM}>
            What to sync
          </PanelButton>
          <PanelButton panel="calendar-disconnect" className={MENU_ITEM_DANGER}>
            Disconnect
          </PanelButton>
        </MoreMenu>
      </Row>
    </SettingsGroup>
  );
}

/** Small Today notice, shown only when calendar sync needs the owner. */
export async function CalendarAttention({ user }: { user: ScheduleUser }) {
  const { conn, conflicts } = await calendarOverview(user);
  if (!conn || conn.status === 'DISCONNECTED') return null;
  const needs = conn.status !== 'CONNECTED' || conflicts.length > 0;
  if (!needs) return null;
  return (
    <p
      role="status"
      className={ui(FORM_MESSAGE, 'mb-5')}
      data-ui="form-message"
    >
      Google Calendar needs attention
      {conflicts.length
        ? `: ${conflicts.length} sync conflict(s)`
        : `: ${statusText[conn.status].toLowerCase()}`}
      .{' '}
      <a {...linkProps()} href="/settings#calendar">
        Open Settings <ArrowRight size={14} aria-hidden="true" />
      </a>
    </p>
  );
}

/** The sync kinds by the group the owner reads, in their first order (WI-167). */
function groupCategories(categories: string[]) {
  const groups = new Map<string, string[]>();
  for (const c of categories) {
    const g = categoryGroup(c);
    groups.set(g, [...(groups.get(g) ?? []), c]);
  }
  return [...groups];
}
