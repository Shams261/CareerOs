import { ImageIcon, Keyboard, Quote, Sun, ALargeSmall } from 'lucide-react';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { ShortcutsToggle } from '@/components/shortcuts-toggle';
import { DailyLineToggle } from '@/features/today/daily-line-card';
import { SETTINGS_GROUP, SettingRow } from '../rows';
import { dayPrintAction } from '@/features/day-print/actions';
import { ThemeSwitch } from '../theme-switch';
import { TextSizeSwitch } from '../text-size-switch';
import { textSizeLabel } from '@/lib/theme';
import type { SettingsView } from '../page-data';
import {
  AGENDA_HEAD,
  AGENDA_HEADING,
  CHECK,
  PLAIN_LIST,
  ui,
} from '@/components/ui/classes';
import { cn } from '@/lib/utils';

/** Appearance: theme, text size, shortcuts, name, the daily line and the day print. */
export function AppearanceGroup({ v }: { v: SettingsView }) {
  const { user, theme, size } = v;
  return (
    <section
      id="appearance"
      className={SETTINGS_GROUP}
      aria-labelledby="theme-heading"
    >
      <div className={AGENDA_HEAD} data-ui="agenda-head">
        <h2 id="theme-heading" className={AGENDA_HEADING}>
          Appearance
        </h2>
      </div>
      <ul className={ui(PLAIN_LIST, 'look:m-0')}>
        <SettingRow
          source="practice"
          icon={<Sun size={22} />}
          label="Theme"
          title={theme === 'dark' ? 'Dark' : 'Light'}
          context="Light is the default; Dark is saved for this browser"
          control={<ThemeSwitch theme={theme} />}
        />
        <SettingRow
          source="practice"
          icon={<ALargeSmall size={22} />}
          label="Text size"
          title={textSizeLabel(size)}
          context="Larger steps the whole app up on screens wider than a phone; kept for this browser"
          control={<TextSizeSwitch size={size} />}
        />
        <SettingRow
          source="practice"
          icon={<Keyboard size={22} />}
          label="Keyboard shortcuts"
          title="Single-key shortcuts on this device"
          context="N, S, J, K, D, C; ? always lists them"
          control={<ShortcutsToggle label="On" className={CHECK} />}
        />
        <SettingRow
          source="practice"
          icon={<Quote size={22} />}
          label="Daily line"
          title="A greeting and a quotation on Today"
          context="Changes with the part of the day; kept for this browser"
          control={<DailyLineToggle label="On" className={CHECK} />}
        />
        <SettingRow
          source="weekly"
          icon={<ImageIcon size={22} />}
          label="Day print"
          title="A print of each closed day"
          context={
            user.dayPrint === false
              ? 'Off'
              : user.dayPrint
                ? 'On'
                : 'On (default)'
          }
          control={
            <ActionForm action={dayPrintAction} label="Day print">
              <Button
                variant="secondary"
                size="small"
                name="choice"
                value={user.dayPrint === false ? 'on' : 'off'}
              >
                {user.dayPrint === false ? 'Turn on' : 'Turn off'}
              </Button>
            </ActionForm>
          }
        />
      </ul>
    </section>
  );
}
