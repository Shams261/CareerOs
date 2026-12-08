import Link from 'next/link';
import { streakFacts } from '@/features/streak/domain';
import { streakFor } from '@/features/streak/service';
import { Plus } from 'lucide-react';
import { owner } from '@/server/db';
import { dayKey, hhmm, shortDate } from '@/lib/time';
import { PanelButton, SidePanel } from '@/components/side-panel';
import { aiState } from '@/features/ai/service';
import { agentSetting } from '@/features/agent/memory-service';
import { readVoiceLang } from '@/features/agent/voice-domain';
import { budgetLine, nearLimit } from '@/features/ai/domain';
import { areasOf, rumiReads } from '@/features/areas/domain';
import { AGENT_NAME } from '@/features/agent/constants';
import { RumiMark } from '@/features/agent/mark';
import { readCut, readMetadata, readTools } from '@/features/agent/plan-domain';
import { conversation, conversations } from '@/features/agent/service';
import { RumiChat } from '@/features/agent/chat';
import { cn } from '@/lib/utils';
import { buttonProps } from '@/components/ui/button-class';
import {
  CARD,
  FORM_MESSAGE,
  MUTED,
  PAGE_HEAD,
  PAGE_HEAD_BUTTONS,
  PLAIN_LIST,
  TODAY_HEAD,
  TODAY_HEAD_ROW,
  TODAY_SUMMARY,
  TODAY_TITLE,
  ui,
} from '@/components/ui/classes';

// The title with Rumi's head beside it.
const TITLE = 'flex items-center gap-2';

export const metadata = { title: `Ask ${AGENT_NAME}` };

function ConversationList({
  list,
  current,
  zone,
}: {
  list: { id: string; title: string; updatedAt: Date }[];
  current: string | null;
  zone: string;
}) {
  return (
    <>
      <Link
        {...buttonProps({ variant: 'secondary', size: 'small' })}
        href="/rumi"
        prefetch={false}
      >
        <Plus size={16} aria-hidden="true" /> New conversation
      </Link>
      {list.length ? (
        <ul className={ui(PLAIN_LIST, 'm-0 grid gap-0.5')}>
          {list.map((c) => (
            <li key={c.id}>
              <Link
                href={`/rumi?c=${c.id}`}
                prefetch={false}
                aria-current={c.id === current ? 'page' : undefined}
                className="grid gap-0.5 rounded-md px-2.5 py-2 text-ink no-underline hover:bg-surface-2 aria-[current=page]:bg-primary-soft"
              >
                <span className="text-[14px] font-semibold [overflow-wrap:anywhere]">
                  {c.title}
                </span>
                {/* Meta text on the teal tint needs the secondary ink for contrast. */}
                <span
                  className={cn(
                    'text-[12px]',
                    c.id === current ? 'text-ink-2' : 'text-meta',
                  )}
                >
                  {shortDate(dayKey(c.updatedAt, zone))}
                  {/* Two conversations with the same title are told apart by time (WI-058). */}
                  {list.some((o) => o.id !== c.id && o.title === c.title)
                    ? ` · ${hhmm(c.updatedAt, zone)}`
                    : ''}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className={MUTED}>No conversations yet.</p>
      )}
    </>
  );
}

/**
 * Ask Rumi (WI-040, ADR-024): saved conversations with an assistant that reads the owner's
 * schedule, study, practice and jobs through read-only tools. It never changes anything.
 */
export default async function Rumi({
  searchParams,
}: {
  searchParams: Promise<{ c?: string }>;
}) {
  const user = await owner();
  const { c } = await searchParams;
  const state = await aiState(user);
  if (!state.configured)
    return (
      <>
        <div className={ui(PAGE_HEAD, PAGE_HEAD_BUTTONS)} data-ui="page-head">
          <h1 className={TITLE}>
            <RumiMark size={36} />
            Ask {AGENT_NAME}
          </h1>
        </div>
        <section className={CARD} aria-labelledby="rumi-off">
          <h2 id="rumi-off">{AGENT_NAME} is not set up on this server</h2>
          <p>
            {AGENT_NAME} needs the OpenRouter key on the server
            (OPENROUTER_API_KEY), the same one Grill Me uses.
          </p>
        </section>
      </>
    );
  const [list, open, setting] = await Promise.all([
    conversations(user),
    c ? conversation(user, c) : null,
    agentSetting(user),
  ]);
  const current = open?.id ?? null;
  return (
    <>
      <header className={TODAY_HEAD} data-ui="today-head">
        <div className={TODAY_HEAD_ROW}>
          <div className={TODAY_TITLE}>
            <h1 className={TITLE}>
              <RumiMark size={36} />
              Ask {AGENT_NAME}
            </h1>
          </div>
          <PanelButton
            panel="rumi-conversations"
            {...buttonProps(
              { variant: 'secondary', size: 'small' },
              'hidden max-[901px]:inline-flex',
            )}
          >
            Conversations
          </PanelButton>
        </div>
        <p className={TODAY_SUMMARY} data-ui="today-summary">
          {state.blocked
            ? `${AGENT_NAME} is off: ${state.blocked}. Check the provider again in Settings.`
            : `Reads your ${rumiReads(areasOf(user))} · never your notes`}
        </p>
      </header>
      {c && !open && (
        <p className={FORM_MESSAGE} data-ui="form-message" role="status">
          This conversation no longer exists. Start a new one.
        </p>
      )}
      <div className="grid grid-cols-[240px_minmax(0,1fr)] items-start gap-5 max-[901px]:grid-cols-[minmax(0,1fr)]">
        <nav
          className="sticky top-4 grid gap-3 max-[901px]:hidden [:where(&_[data-ui~=button])]:justify-self-start"
          aria-label="Conversations"
        >
          <ConversationList
            list={list}
            current={current}
            zone={user.timezone}
          />
        </nav>
        <RumiChat
          key={current ?? 'new'}
          conversationId={current}
          title={open?.title ?? null}
          initial={(open?.messages ?? []).map((m) => ({
            id: m.id,
            role: m.role,
            content: m.content,
            ...readMetadata(m.metadata),
            tools: readTools(m.metadata),
            cut: readCut(m.metadata),
          }))}
          budget={budgetLine(state.spent, state.limit)}
          nearCap={nearLimit(state.spent, state.limit)}
          today={dayKey(new Date(), user.timezone)}
          brief={streakFacts(await streakFor(user))}
          sees={rumiReads(areasOf(user))}
          voice={{
            consented: !!setting.voiceConsentAt,
            lang: readVoiceLang(setting.voiceLang),
            speakReplies: setting.speakReplies,
          }}
        />
      </div>
      <SidePanel id="rumi-conversations" title="Conversations">
        <ConversationList list={list} current={current} zone={user.timezone} />
      </SidePanel>
    </>
  );
}
