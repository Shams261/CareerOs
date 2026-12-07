import { Download, Library, Server } from 'lucide-react';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { SidePanel } from '@/components/side-panel';
import { restoreCurriculumAction } from '@/features/curriculum/actions';
import { SETTINGS_GROUP, SettingRow } from '../rows';
import { dayKey, shortDate } from '@/lib/time';
import type { SettingsView } from '../page-data';
import {
  AGENDA_HEAD,
  AGENDA_HEADING,
  PLAIN_LIST,
  ui,
} from '@/components/ui/classes';
import { cn } from '@/lib/utils';

/** Data: the curriculum, export and, when it needs the owner, the system (Rumi and AI have their own group since WI-141). */
export function DataGroup({ v }: { v: SettingsView }) {
  const { user, curriculum, healthy, statusLine } = v;
  return (
    <section
      id="data"
      className={SETTINGS_GROUP}
      aria-labelledby="data-heading"
    >
      <div className={AGENDA_HEAD} data-ui="agenda-head">
        <h2 id="data-heading" className={AGENDA_HEADING}>
          Data
        </h2>
      </div>
      <ul className={ui(PLAIN_LIST, 'look:m-0')}>
        {curriculum && (
          <SettingRow
            source="roadmap"
            icon={<Library size={22} />}
            label="Default curriculum"
            title={`${curriculum.roadmaps} roadmaps · ${curriculum.problems} practice problems`}
            context={`Published ${shortDate(dayKey(curriculum.publishedAt, user.timezone))} · ready to add in Roadmap and Practice`}
            panel="curriculum"
          />
        )}
        <SettingRow
          source="weekly"
          icon={<Download size={22} />}
          label="Export"
          title="Download my data"
          context="JSON · without credentials or device keys"
          href="/api/export"
          download
        />
        {/* The technical line shows only when something needs the owner (WI-063). */}
        {!healthy && (
          <SettingRow
            source="weekly"
            icon={<Server size={22} />}
            label="System"
            title="Needs attention"
            context={statusLine}
          />
        )}
      </ul>
      <SidePanel id="curriculum" title="Default curriculum">
        <p>
          Restore brings back any default roadmap, item or practice problem that
          is missing, archived or hidden. Your marks, attempts and notes stay as
          they are.
        </p>
        <ActionForm
          action={restoreCurriculumAction}
          label="Restore default curriculum"
        >
          <Button variant="secondary">Restore default curriculum</Button>
        </ActionForm>
      </SidePanel>
    </section>
  );
}
