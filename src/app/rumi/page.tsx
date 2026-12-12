import { owner } from '@/server/db';
import { dayKey } from '@/lib/time';
import { PanelButton, SidePanel } from '@/components/side-panel';
import { aiState } from '@/features/ai/service';
import { agentSetting } from '@/features/agent/memory-service';
import { readVoiceLang } from '@/features/agent/voice-domain';
import { budgetLine, nearLimit } from '@/features/ai/domain';
import { areasOf, rumiReads } from '@/features/areas/domain';
import { AGENT_NAME } from '@/features/agent/constants';
import { messageView } from '@/features/agent/plan-domain';
import { capFor, conversation, conversations } from '@/features/agent/service';
import { RumiChat } from '@/features/agent/chat';
import { historyRows } from '@/features/agent/history';
import { HistoryList, NewConversation } from '@/features/agent/history-list';
import { BAR_TITLE } from '@/components/bar-title';
import { buttonProps } from '@/components/ui/button-class';
import { CARD, FORM_MESSAGE } from '@/components/ui/classes';
import { addressId } from '@/lib/validation';

export const metadata = { title: AGENT_NAME };

const TITLE =
  'm-0 font-display text-[32px] leading-none font-semibold tracking-[-0.01em] phone:text-[28px]';
/**
 * The app screen (WI-162, audit F): History beside the chat on a wide screen, the chat alone on
 * a narrow one, both as tall as the window allows under the header and the title, so the log
 * scrolls inside and the composer stays in view (above the phone's bar).
 */
const SCREEN =
  'grid h-[calc(100dvh-112px)] min-h-[380px] grid-cols-[240px_minmax(0,1fr)] gap-5 min-[701px]:max-[999px]:h-[calc(100dvh-178px)] max-[901px]:grid-cols-[minmax(0,1fr)] phone:-mx-[18px] phone:h-[calc(100dvh-210px-env(safe-area-inset-bottom))]';

/**
 * Rumi (WI-040, ADR-024; one screen since WI-162): saved conversations with the assistant that
 * reads the owner's goals, study, practice and jobs and changes only what the owner asks for.
 */
export default async function Rumi({
  searchParams,
}: {
  searchParams: Promise<{ c?: string }>;
}) {
  const user = await owner();
  // WI-166: an address value that cannot be an id (a NUL byte, say) is no conversation.
  const c = addressId((await searchParams).c);
  const state = await aiState(user);
  if (!state.configured)
    return (
      <>
        <header className={BAR_TITLE}>
          <h1 className={TITLE}>{AGENT_NAME}</h1>
        </header>
        <section className={CARD} aria-labelledby="rumi-off">
          <h2 id="rumi-off">{AGENT_NAME} is not set up on this server</h2>
          <p>
            {AGENT_NAME} needs the OpenRouter key on the server
            (OPENROUTER_API_KEY), the same one Quiz me uses.
          </p>
        </section>
      </>
    );
  const now = new Date();
  const [list, open, setting] = await Promise.all([
    conversations(user),
    c ? conversation(user, c) : null,
    agentSetting(user),
  ]);
  const current = open?.id ?? null;
  const rows = historyRows(list, now, user.timezone);
  return (
    <>
      <header className={BAR_TITLE}>
        <h1 className={TITLE}>{AGENT_NAME}</h1>
        <NewConversation className="max-[901px]:hidden" />
        <PanelButton
          panel="rumi-history"
          {...buttonProps(
            { variant: 'secondary', size: 'small' },
            'hidden max-[901px]:inline-flex',
          )}
        >
          History
        </PanelButton>
      </header>
      {c && !open && (
        <p className={FORM_MESSAGE} data-ui="form-message" role="status">
          This conversation no longer exists. Start a new one.
        </p>
      )}
      {state.blocked && (
        <p className={FORM_MESSAGE} data-ui="form-message" role="status">
          {AGENT_NAME} is off: {state.blocked}. Check the provider again in
          Settings.
        </p>
      )}
      <div className={SCREEN}>
        <nav
          className="min-h-0 overflow-y-auto pr-1 max-[901px]:hidden"
          aria-label="History"
        >
          <HistoryList rows={rows} current={current} />
        </nav>
        <RumiChat
          conversationId={current}
          title={open?.title ?? null}
          initial={(open?.messages ?? []).map(messageView)}
          budget={budgetLine(state.spent, state.limit)}
          nearCap={nearLimit(state.spent, state.limit)}
          capped={capFor(state)}
          today={dayKey(now, user.timezone)}
          sees={rumiReads(areasOf(user))}
          voice={{
            consented: !!setting.voiceConsentAt,
            lang: readVoiceLang(setting.voiceLang),
            speakReplies: setting.speakReplies,
          }}
        />
      </div>
      <SidePanel id="rumi-history" title="History">
        <div className="grid gap-4">
          <NewConversation className="justify-self-start" />
          <HistoryList rows={rows} current={current} />
        </div>
      </SidePanel>
    </>
  );
}
