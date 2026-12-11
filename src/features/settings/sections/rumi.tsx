import { RumiButtonSetting } from '@/features/agent/button-setting';
import { MemoryToggle, StyleSwitch } from '@/features/agent/memory-controls';
import { asksFirstAction, rumiStyleAction } from '@/features/agent/actions';
import { RUMI_STYLES } from '@/features/agent/domain';
import { SidePanel, PanelButton } from '@/components/side-panel';
import { ActionForm } from '@/components/action-form';
import { SwitchButton } from '@/components/ui/switch';
import { Row, ROW_BTN, SettingsGroup } from '@/components/settings-rows';
import { dayKey } from '@/lib/time';
import { AiSettings } from '@/features/ai/settings';
import { aiEnabledAction } from '@/features/ai/actions';
import { budgetLine, withinLimit } from '@/features/ai/domain';
import {
  MemorySettings,
  STYLE_WORDS,
  memoryContext,
} from '@/features/agent/memory';
import { VoiceSettings } from '@/features/agent/voice-settings';
import { readVoiceLang, VOICE_LANGS } from '@/features/agent/voice-domain';
import { AGENT_NAME } from '@/features/agent/constants';
import type { SettingsView } from '../page-data';

const voiceLangName = (code: string) =>
  VOICE_LANGS.find(([c]) => c === code)?.[1] ?? 'English (India)';

/**
 * Rumi (WI-141; redrawn in WI-165): whether Rumi asks before a change, how it speaks, what it
 * knows, talking to it, its round button, the month's AI limit, and Quiz me. The "AI" row that
 * said "Off" while Rumi answered is two rows now: the limit, which is what stops Rumi, and
 * Quiz me, which is what that switch always was.
 */
export function RumiGroup({ v }: { v: SettingsView }) {
  const { user, now, rumiButton, ai, memoryLines, agent, style } = v;
  const limitFact = !ai.configured
    ? 'AI is not set up on this server'
    : ai.blocked
      ? `Unavailable · ${ai.blocked}`
      : `${budgetLine(ai.spent, ai.limit)}${withinLimit(ai.spent, 0, ai.limit) ? '' : ` · reached: ${AGENT_NAME} waits for next month`}`;
  return (
    <SettingsGroup
      id="rumi"
      title={AGENT_NAME}
      after={
        <>
          <SidePanel id="ai" title="Monthly AI limit">
            <AiSettings state={ai} zone={user.timezone} cache={v.rumiCache} />
          </SidePanel>
          <SidePanel id="rumi-voice" title={`Talk to ${AGENT_NAME}`}>
            <VoiceSettings
              state={{
                consented: !!agent.voiceConsentAt,
                lang: readVoiceLang(agent.voiceLang),
                speakReplies: agent.speakReplies,
              }}
            />
          </SidePanel>
          <SidePanel id="rumi-memory" title={`${AGENT_NAME} knows`}>
            <MemorySettings
              lines={memoryLines}
              today={dayKey(now, user.timezone)}
              memoryEnabled={agent.memoryEnabled}
            />
          </SidePanel>
        </>
      }
    >
      {ai.configured && (
        <>
          <Row
            name="Ask before changing anything"
            fact={
              user.rumiAsksFirst
                ? 'Every change waits on a card for your press'
                : 'Small changes are made at once, each with Undo'
            }
          >
            <MemoryToggle
              enabled={user.rumiAsksFirst}
              action={asksFirstAction}
              label="Ask before changing anything"
            />
          </Row>
          <Row name={`How ${AGENT_NAME} speaks`} wide>
            <StyleSwitch
              style={style}
              action={rumiStyleAction}
              options={RUMI_STYLES.map((s) => [s, STYLE_WORDS[s]])}
            />
          </Row>
          <Row name={`${AGENT_NAME} knows`} fact={memoryContext(memoryLines)}>
            <PanelButton
              panel="rumi-memory"
              aria-label={`Open ${AGENT_NAME} knows`}
              data-ui="button"
              className={ROW_BTN}
            >
              Open
            </PanelButton>
          </Row>
          <Row
            name={`Talk to ${AGENT_NAME}`}
            fact={
              agent.voiceConsentAt
                ? `On · ${voiceLangName(agent.voiceLang)}${agent.speakReplies ? ' · replies read aloud' : ''}`
                : 'Off'
            }
          >
            <PanelButton
              panel="rumi-voice"
              aria-label={`Change talking to ${AGENT_NAME}`}
              data-ui="button"
              className={ROW_BTN}
            >
              Change
            </PanelButton>
          </Row>
          <Row name="Round button" fact="On every page, for this browser" wide>
            <RumiButtonSetting initial={rumiButton} />
          </Row>
        </>
      )}
      <Row name="Monthly AI limit" fact={limitFact}>
        <PanelButton
          panel="ai"
          aria-label="Change the monthly AI limit"
          data-ui="button"
          className={ROW_BTN}
        >
          Change
        </PanelButton>
      </Row>
      {ai.configured && !ai.blocked && (
        <Row name="Quiz me" fact="Questions on a roadmap item, from its menu">
          <ActionForm action={aiEnabledAction} label="Quiz me" toast quiet>
            {!ai.enabled && <input type="hidden" name="enabled" value="on" />}
            <SwitchButton on={ai.enabled} label="Quiz me" />
          </ActionForm>
        </Row>
      )}
    </SettingsGroup>
  );
}
