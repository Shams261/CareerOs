import { Row, ROW_BTN, SettingsGroup } from '@/components/settings-rows';
import type { SettingsView } from '../page-data';

/**
 * Data: the owner's copy of everything, and the system's line only when it needs the owner
 * (WI-063). The Default curriculum row left with WI-165: Roadmap and Practice offer the ready
 * roadmaps themselves since WI-159.
 */
export function DataGroup({ v }: { v: SettingsView }) {
  const { healthy, statusLine } = v;
  return (
    <SettingsGroup id="data" title="Data">
      <Row
        name="Download my data"
        fact="Everything you have recorded, in one file"
      >
        <a
          href="/api/export"
          download
          data-ui="button"
          className={ROW_BTN}
          aria-label="Download my data"
        >
          Download
        </a>
      </Row>
      {!healthy && <Row name="Needs attention" fact={statusLine} />}
    </SettingsGroup>
  );
}
