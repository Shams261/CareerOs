import { Briefcase, Code2 } from 'lucide-react';
import { AreaSwitch } from '@/features/areas/switch';
import { AREAS, areasOf } from '@/features/areas/domain';
import { SETTINGS_GROUP, SettingRow } from '../rows';
import type { SettingsView } from '../page-data';
import {
  AGENDA_HEAD,
  AGENDA_HEADING,
  PLAIN_LIST,
  ui,
} from '@/components/ui/classes';

/** Areas (WI-153): Practice and Jobs, each with its own switch. Off hides it, deletes nothing. */
export function AreasGroup({ v }: { v: SettingsView }) {
  const on = areasOf(v.user);
  return (
    <section
      id="areas"
      className={SETTINGS_GROUP}
      aria-labelledby="areas-heading"
    >
      <div className={AGENDA_HEAD} data-ui="agenda-head">
        <h2 id="areas-heading" className={AGENDA_HEADING}>
          Areas
        </h2>
      </div>
      <ul className={ui(PLAIN_LIST, 'look:m-0')}>
        <SettingRow
          source="practice"
          icon={<Code2 size={22} />}
          label={on.practice ? 'On' : 'Off'}
          title={AREAS.practice.label}
          context={AREAS.practice.context}
          control={<AreaSwitch area="practice" on={on.practice} />}
        />
        <SettingRow
          source="job"
          icon={<Briefcase size={22} />}
          label={on.jobs ? 'On' : 'Off'}
          title={AREAS.jobs.label}
          context={AREAS.jobs.context}
          control={<AreaSwitch area="jobs" on={on.jobs} />}
        />
      </ul>
    </section>
  );
}
