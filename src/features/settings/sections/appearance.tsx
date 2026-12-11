import { ShortcutsToggle } from '@/components/shortcuts-toggle';
import { DailyLineToggle } from '@/features/today/daily-line-card';
import { Row, SettingsGroup } from '@/components/settings-rows';
import { ThemeSwitch } from '../theme-switch';
import { TextSizeSwitch } from '../text-size-switch';
import type { SettingsView } from '../page-data';

/**
 * Look (Appearance until WI-165): what is kept for this browser. Theme, text size, the
 * quotation on Home and the single-key shortcuts. Text size and the shortcuts are not shown on
 * a phone, where the first does nothing and there are no keys. Day print left with WI-165.
 */
export function AppearanceGroup({ v }: { v: SettingsView }) {
  const { theme, size } = v;
  return (
    <SettingsGroup id="appearance" title="Look" fact="Kept for this browser">
      <Row name="Theme" wide>
        <ThemeSwitch theme={theme} />
      </Row>
      <Row name="Text size" className="phone:hidden" wide>
        <TextSizeSwitch size={size} />
      </Row>
      <Row name="Quotation on Home" fact="One line under the greeting">
        <DailyLineToggle label="Quotation on Home" asSwitch />
      </Row>
      <Row
        name="Keyboard shortcuts"
        fact="Single keys such as N for a new goal; ? lists a page's own"
        className="phone:hidden"
      >
        <ShortcutsToggle label="Single-key shortcuts" asSwitch />
      </Row>
    </SettingsGroup>
  );
}
