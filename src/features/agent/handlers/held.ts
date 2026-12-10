import 'server-only';
/**
 * A change Rumi would make at once, shown as a card (WI-162): "What now?"'s Start
 * (`offer_start`) and every change while "Ask before changing anything" is on (`ask_first`,
 * decision D18). The press runs the change's own handler under the press's lock, so it is the
 * same service, the same refusals and the same Undo as the change made at once.
 */
import { UserError } from '@/lib/action-error';
import { weekdayDate } from '@/lib/time';
import { WRITE_CARD_WORDS, type WriteTool } from '@/features/agent/text';
import type { ActionCard } from '../request-domain';
import { WRITES } from './write-map';
import type { CardHandler } from './card';

/** What the held change will do, in the card's first line. */
function describe(tool: WriteTool, args: Record<string, unknown>) {
  const a = args as Record<string, string | number | undefined>;
  const words = WRITE_CARD_WORDS[tool];
  const what =
    a.title ??
    a.text ??
    a.body ??
    (a.company ? `${a.company} · ${a.role}` : undefined) ??
    (tool === 'rest_today' ? 'Today' : undefined);
  // Days as the screens write them ("Fri 11 Dec"), never ISO (merge C's acceptance run).
  const extra = [
    typeof a.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(a.day)
      ? weekdayDate(a.day)
      : a.day,
    a.start,
    a.minutes ? `${a.minutes} min` : undefined,
  ].filter(Boolean);
  return [
    `${words.apply}${what ? `: ${what}` : ''}`,
    ...(extra.length ? [extra.join(' · ')] : []),
  ];
}

async function run(
  tool: WriteTool,
  args: Record<string, unknown>,
  ctx: Parameters<CardHandler['apply']>[0],
): Promise<ActionCard['undo'] | null> {
  const out = await WRITES[tool].run(
    { ...ctx, before: await WRITES[tool].before?.(ctx.user) },
    args,
  );
  const result = out.result as { done?: boolean; error?: string };
  if (!out.action) throw new UserError(result.error ?? 'Nothing changed.');
  return out.action.undo;
}

export const offerStart: CardHandler = {
  async prepare({ card }, raw) {
    return card(describe('start_goal', raw), {});
  },
  apply: (ctx, c) => run('start_goal', c.args, ctx),
};

export const askFirst: CardHandler = {
  async prepare({ card }, raw) {
    const { tool, args } = raw as {
      tool: WriteTool;
      args: Record<string, unknown>;
    };
    return card(describe(tool, args), {});
  },
  apply: (ctx, c) =>
    run(c.args.tool as WriteTool, c.args.args as Record<string, unknown>, ctx),
};
