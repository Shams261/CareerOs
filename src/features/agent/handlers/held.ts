import 'server-only';
/**
 * A change Rumi would make at once, shown as a card (WI-162): "What now?"'s Start
 * (`offer_start`) and every change while "Ask before changing anything" is on (`ask_first`,
 * decision D18). The press runs the change's own handler under the press's lock, so it is the
 * same service, the same refusals and the same Undo as the change made at once.
 */
import { UserError } from '@/lib/action-error';
import { shownTitle } from '@/lib/item-href';
import { clockTime, dayKey, weekdayDate } from '@/lib/time';
import { db } from '@/server/db';
import type { ScheduleUser } from '@/server/lock';
import { ownReminderWords } from '@/features/notifications/own-reminder-domain';
import { WRITE_CARD_WORDS, type WriteTool } from '@/features/agent/text';
import type { ActionCard } from '../request-domain';
import { WRITES } from './write-map';
import type { CardHandler } from './card';

/**
 * The record a held change acts on, by its id, as the owner's screens name it (WI-167, T2-10):
 * the goal Start or Done reaches, the reminder Remove takes away. Nothing when it is not the
 * owner's; the press then refuses as the change made at once would.
 */
async function named(
  user: ScheduleUser,
  tool: WriteTool,
  a: Record<string, unknown>,
  ctx: { zone: string; today: string },
): Promise<{ what?: string; when?: string }> {
  const id = (k: string) =>
    typeof a[k] === 'string' ? (a[k] as string) : null;
  const userId = user.id;
  if (tool === 'cancel_reminder' && id('reminderId')) {
    const row = await db().notificationLog.findFirst({
      where: { id: id('reminderId')!, userId, type: 'REMINDER' },
      select: { scheduledFor: true, metadata: true, body: true },
    });
    if (!row) return {};
    const day = dayKey(row.scheduledFor, ctx.zone);
    return {
      what: ownReminderWords(row.metadata) ?? row.body,
      when: `${day === ctx.today ? 'Today' : weekdayDate(day)} · ${clockTime(row.scheduledFor, ctx.zone)}`,
    };
  }
  const title = (r: { title: string } | null) => r?.title;
  if (id('goalId'))
    return {
      what: title(
        await db().weekGoal.findFirst({
          where: { id: id('goalId')!, userId },
          select: { title: true },
        }),
      ),
    };
  if (id('blockId'))
    return {
      what: title(
        await db().timeBlock.findFirst({
          where: { id: id('blockId')!, dailyPlan: { userId } },
          select: { title: true },
        }),
      ),
    };
  if (id('problemId'))
    return {
      what: title(
        await db().dsaProblem.findFirst({
          where: { id: id('problemId')!, userId },
          select: { title: true },
        }),
      ),
    };
  if (id('itemId')) {
    const item = await db().roadmapItem.findFirst({
      where: { id: id('itemId')!, userId },
      select: { title: true },
    });
    return { what: item ? shownTitle(item.title) : undefined };
  }
  return {};
}

/**
 * What the held change will do: the change's verb and the thing it acts on in the card's first
 * line ("Start: Graphs", "Set reminder: stretch"), its day, time and length in the second.
 * Since WI-167 (T2-10) a change by id names its record, and a reminder its words and time.
 */
async function describe(
  user: ScheduleUser,
  tool: WriteTool,
  args: Record<string, unknown>,
  ctx: { zone: string; today: string },
) {
  const a = args as Record<string, string | number | undefined>;
  const words = WRITE_CARD_WORDS[tool];
  const found = await named(user, tool, args, ctx);
  const what =
    found.what ??
    a.title ??
    a.text ??
    a.body ??
    a.words ??
    (a.company ? `${a.company} · ${a.role}` : undefined) ??
    (tool === 'rest_today' ? 'Today' : undefined);
  const reminder = tool === 'set_reminder';
  // Days as the screens write them ("Fri 11 Dec"), never ISO (merge C's acceptance run).
  const extra = [
    found.when,
    typeof a.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(a.day)
      ? weekdayDate(a.day)
      : a.day,
    a.start,
    a.time,
    a.minutes
      ? reminder
        ? `In ${a.minutes} min`
        : `${a.minutes} min`
      : // Start's length when none was said: the 25 minutes it starts.
        tool === 'start_goal'
        ? '25 min'
        : undefined,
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
  async prepare({ card, user, zone, today }, raw) {
    return card(await describe(user, 'start_goal', raw, { zone, today }), {});
  },
  apply: (ctx, c) => run('start_goal', c.args, ctx),
};

export const askFirst: CardHandler = {
  async prepare({ card, user, zone, today }, raw) {
    const { tool, args } = raw as {
      tool: WriteTool;
      args: Record<string, unknown>;
    };
    return card(await describe(user, tool, args, { zone, today }), {});
  },
  apply: (ctx, c) =>
    run(c.args.tool as WriteTool, c.args.args as Record<string, unknown>, ctx),
};
