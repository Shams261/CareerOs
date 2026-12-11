import { AreaSwitch } from '@/features/areas/switch';
import { AREAS, areasOf } from '@/features/areas/domain';
import { Row, SettingsGroup } from '@/components/settings-rows';
import type { SettingsView } from '../page-data';

/**
 * Areas (WI-153; redrawn in WI-165): Practice and Jobs, each with one switch. The fact says
 * what Off does before it is pressed: the area is hidden and nothing is deleted.
 */
export function AreasGroup({ v }: { v: SettingsView }) {
  const on = areasOf(v.user);
  return (
    <SettingsGroup id="areas" title="Areas">
      {(['practice', 'jobs'] as const).map((area) => (
        <Row
          key={area}
          name={AREAS[area].label}
          fact={
            on[area]
              ? AREAS[area].context
              : 'Hidden everywhere · nothing is deleted'
          }
        >
          <AreaSwitch area={area} on={on[area]} />
        </Row>
      ))}
    </SettingsGroup>
  );
}
