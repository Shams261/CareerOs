import Link from 'next/link';
import { Row, ROW_BTN, SettingsGroup } from '@/components/settings-rows';
import { PanelButton, SidePanel } from '@/components/side-panel';
import { plural } from '@/lib/copy';
import { StartFreshForm } from '@/features/sprint/start-fresh-form';
import { SprintLengthChoice } from '@/features/sprint/length-choice';
import {
  emptyStretch,
  sprintChip,
  sprintEndLine,
  sprintStatus,
  stretchLine,
} from '@/features/sprint/domain';
import { shortDate } from '@/lib/time';
import type { SettingsView } from '../page-data';

/**
 * Data: the owner's copy of everything, and the system's line only when it needs the owner
 * (WI-063). The Default curriculum row left with WI-165: Roadmap and Practice offer the ready
 * roadmaps themselves since WI-159. WI-169 (ADR-044): the sprint's length, the kept sprints and
 * Start fresh.
 */
export function DataGroup({ v }: { v: SettingsView }) {
  const { healthy, statusLine, startFresh } = v;
  return (
    <SettingsGroup
      id="data"
      title="Data"
      after={
        <SidePanel id="start-fresh" title="Start fresh" variant="modal">
          <StartFreshForm
            stretch={startFresh.stretch}
            defaultName={startFresh.defaultName}
            sprintDays={startFresh.sprintDays}
          />
        </SidePanel>
      }
    >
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
      <Row
        name="Sprint length"
        fact={(() => {
          const s = sprintStatus(
            {
              startedOn: startFresh.sprintStartedOn,
              days: startFresh.sprintDays,
            },
            startFresh.today,
          );
          return s
            ? s.ended
              ? `${sprintEndLine(s.of)} Choose a length to count again from today`
              : `${sprintChip(s)} · from ${shortDate(startFresh.sprintStartedOn!)}`
            : 'None: the sprint runs until you start fresh';
        })()}
        wide
      >
        <SprintLengthChoice days={startFresh.sprintDays} />
      </Row>
      <Row
        name="Saved sprints"
        fact={
          startFresh.kept ? (
            <Link href="/progress#sprints">
              {plural(startFresh.kept, 'sprint')} in Progress
            </Link>
          ) : (
            'None yet. Start fresh can keep this one.'
          )
        }
      />
      <Row
        name="Start fresh"
        fact={
          emptyStretch(startFresh.stretch)
            ? 'Nothing recorded yet'
            : stretchLine(startFresh.stretch)
        }
      >
        <PanelButton
          panel="start-fresh"
          data-ui="button"
          className={ROW_BTN}
          aria-label="Start fresh"
        >
          Start fresh
        </PanelButton>
      </Row>
      {!healthy && <Row name="Needs attention" fact={statusLine} />}
    </SettingsGroup>
  );
}
