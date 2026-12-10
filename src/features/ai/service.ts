import 'server-only';
import { UserError } from '@/lib/action-error';
import { streamReader, type StreamEvent } from './stream';
import { streamClock } from './clock';
import { z } from 'zod';
import { db } from '@/server/db';
import type { Prisma } from '@/generated/prisma/client';
import { aiConfig, type AiConfig } from '@/lib/env';
import { dayKey, shortDate } from '@/lib/time';
import { isTestNamed } from '@/lib/test-data';
import { recordRun } from '@/server/jobs';
import { locked, type ScheduleUser } from '@/server/lock';
import {
  CHECK_MAX_AGE_MS,
  costMicros,
  BRIEF_RETRY,
  ENDPOINT,
  evaluateProvider,
  firstMessages,
  hasSubstance,
  MODEL,
  monthWindow,
  PROVIDER_NAME,
  RATE,
  readLadder,
  requestBody,
  reservationMicros,
  studyInput,
  TIMEOUT_MS,
  STREAM_CLOCKS,
  withinLimit,
  type MonthlyLimit,
  LADDER_FORMAT,
  type Ladder,
  type Message,
  type OutputFormat,
  type Ticks,
} from './domain';

export type Fetcher = typeof fetch;
/** A refusal the owner can act on; no request was sent. */
export class AiRefusal extends UserError {
  name = 'AiRefusal';
}
/** The provider could not give a usable answer; the message stays general. */
export class AiUnavailable extends UserError {
  name = 'AiUnavailable';
}
export const UNAVAILABLE = 'Quiz me is unavailable right now.';

/** Spend this month (pending reservations included), in millionths of a US dollar. */
async function monthSpend(
  client: Pick<Prisma.TransactionClient, 'aiUsage'>,
  user: ScheduleUser,
  now: Date,
) {
  const w = monthWindow(dayKey(now, user.timezone), user.timezone);
  const sum = await client.aiUsage.aggregate({
    where: { userId: user.id, createdAt: { gte: w.start, lt: w.end } },
    _sum: { costMicros: true },
  });
  return { spent: sum._sum.costMicros ?? 0, resetDay: w.resetDay };
}

/** Rumi's chat calls this month: how many, their input and how much of it was cached. */
export async function rumiCacheUse(user: ScheduleUser, now = new Date()) {
  const w = monthWindow(dayKey(now, user.timezone), user.timezone);
  const sum = await db().aiUsage.aggregate({
    where: {
      userId: user.id,
      feature: 'AGENT_CHAT',
      createdAt: { gte: w.start, lt: w.end },
    },
    _count: { _all: true },
    _sum: { inputTokens: true, cachedTokens: true },
  });
  return {
    calls: sum._count._all,
    input: sum._sum.inputTokens ?? 0,
    cached: sum._sum.cachedTokens ?? 0,
  };
}

/** The owner's monthly limit (WI-114); null when they have set none. */
async function monthlyLimit(
  client: Pick<Prisma.TransactionClient, 'aiSetting'>,
  userId: string,
): Promise<MonthlyLimit> {
  const row = await client.aiSetting.findUnique({
    where: { userId },
    select: { monthlyLimitMicros: true },
  });
  return row?.monthlyLimitMicros ?? null;
}
/** Settings → AI: the owner sets or clears the monthly limit. */
export async function setMonthlyLimit(user: ScheduleUser, limit: MonthlyLimit) {
  await db().aiSetting.upsert({
    where: { userId: user.id },
    update: { monthlyLimitMicros: limit },
    create: { userId: user.id, monthlyLimitMicros: limit },
  });
}

/** What the page needs to know: configured, switched on, blocked, and the month's spend. */
export async function aiState(user: ScheduleUser, now = new Date()) {
  const configured = !!aiConfig();
  if (!configured)
    return {
      configured,
      enabled: false,
      blocked: null,
      checkedAt: null,
      spent: 0,
      limit: null as MonthlyLimit,
      resetDay: monthWindow(dayKey(now, user.timezone), user.timezone).resetDay,
    };
  const [setting, spend] = await Promise.all([
    db().aiSetting.findUnique({ where: { userId: user.id } }),
    monthSpend(db(), user, now),
  ]);
  return {
    configured,
    enabled: setting?.enabled ?? true,
    blocked: setting?.blockedAt ? (setting.blockedReason ?? UNAVAILABLE) : null,
    checkedAt: setting?.checkedAt ?? null,
    limit: (setting?.monthlyLimitMicros ?? null) as MonthlyLimit,
    ...spend,
  };
}

async function getJson(url: string, fetcher: Fetcher) {
  const res = await fetcher(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new AiUnavailable(`HTTP ${res.status}`);
  return res.json();
}
/** Runs the ADR-022 check against OpenRouter's public lists (no key is sent). */
async function checkProvider(cfg: AiConfig, fetcher: Fetcher = fetch) {
  try {
    const [endpoints, zdr] = await Promise.all([
      getJson(`${cfg.baseUrl}/models/${MODEL}/endpoints`, fetcher),
      getJson(`${cfg.baseUrl}/endpoints/zdr`, fetcher),
    ]);
    return evaluateProvider(endpoints, zdr);
  } catch (error) {
    console.error(
      '[study] provider check failed',
      error instanceof Error ? error.name : 'Error',
    );
    return { ok: false as const, reason: 'OpenRouter could not be checked' };
  }
}

/**
 * Applies a check to one owner. A failure blocks Grill Me; only the owner's own "Check again"
 * lifts a block, and only when the check passes.
 */
async function applyCheck(
  userId: string,
  result: { ok: boolean; reason: string | null },
  byOwner: boolean,
  now: Date,
) {
  const block = result.ok
    ? byOwner
      ? { blockedAt: null, blockedReason: null }
      : {}
    : { blockedAt: now, blockedReason: result.reason };
  await db().aiSetting.upsert({
    where: { userId },
    create: { userId, checkedAt: now, ...block },
    update: { checkedAt: now, ...block },
  });
}
export async function checkAgain(
  user: ScheduleUser,
  now = new Date(),
  fetcher: Fetcher = fetch,
) {
  const cfg = aiConfig();
  if (!cfg) throw new AiRefusal('Quiz me is not configured on this server.');
  const result = await checkProvider(cfg, fetcher);
  await applyCheck(user.id, result, true, now);
  return result;
}
/**
 * Once a day from the scheduler: the same check, applied to every owner who has used Grill
 * Me (a first use always checks first). It can block but never lifts a block.
 */
export async function dailyProviderCheck(
  now = new Date(),
  fetcher: Fetcher = fetch,
) {
  const cfg = aiConfig();
  if (!cfg) return null;
  const last = await db().jobRun.findUnique({
    where: { name: 'ai-provider-check' },
  });
  if (last?.lastStartedAt && +now - +last.lastStartedAt < 20 * 3600_000)
    return null;
  return recordRun('ai-provider-check', async () => {
    const result = await checkProvider(cfg, fetcher);
    await db().aiSetting.updateMany({
      data: result.ok
        ? { checkedAt: now }
        : { checkedAt: now, blockedAt: now, blockedReason: result.reason },
    });
    return { ok: result.ok };
  });
}

export const settle = (
  id: string,
  data: {
    outcome: 'OK' | 'FAILED';
    costMicros: number;
    inputTokens?: number;
    outputTokens?: number;
    /** WI-162 (Part 9.1): input tokens read from the provider's cache. */
    cachedTokens?: number;
    durationMs: number;
    /** A short code for a failed call (WI-150); never the prompt or the answer. */
    failure?: string;
  },
) => db().aiUsage.update({ where: { id }, data });

/** The owner's switch and the provider check, before any AI request. */
export async function ready(
  user: ScheduleUser,
  cfg: AiConfig,
  now: Date,
  fetcher: Fetcher,
  /** Ask Rumi (WI-040) runs only on the owner's own message, so the Grill Me switch is not its. */
  { requireEnabled = true }: { requireEnabled?: boolean } = {},
) {
  let setting = await db().aiSetting.findUnique({ where: { userId: user.id } });
  if (requireEnabled && setting && !setting.enabled)
    throw new AiRefusal('Quiz me is turned off in Settings.');
  if (!setting?.checkedAt || +now - +setting.checkedAt > CHECK_MAX_AGE_MS) {
    await applyCheck(user.id, await checkProvider(cfg, fetcher), false, now);
    setting = await db().aiSetting.findUnique({ where: { userId: user.id } });
  }
  if (setting?.blockedAt) throw new AiRefusal(UNAVAILABLE);
}

/** What OpenRouter answers: the parts Silsila reads. */
type ModelAnswer = {
  provider?: unknown;
  usage?: unknown;
  choices?: {
    message?: {
      content?: unknown;
      tool_calls?: unknown;
      annotations?: unknown;
    };
    finish_reason?: unknown;
  }[];
};
/** How one feature's refusals and log lines read. */
export type CallWords = {
  unavailable: string;
  /** The rate-limit refusal; without it, this call skips the per-call rate limit. */
  tooMany?: string;
  budgetUsed: (resetDay: string) => string;
  /** The log prefix, such as "[study] grill". */
  log: string;
};
const GRILL_WORDS: CallWords = {
  unavailable: UNAVAILABLE,
  tooMany: 'That is enough Quiz me for now. Try again in a while.',
  budgetUsed: (day) =>
    `Your monthly AI limit is reached. Quiz me returns on ${shortDate(day)}, or raise the limit in Settings.`,
  log: '[study] grill',
};

/**
 * One model call, shared by `ask()` and Ask Rumi (WI-040). It is reserved in the ledger under
 * the owner lock before it is sent, so the cap (and, for one-shot features, the rate limit)
 * holds; the answer must come from the pinned provider, else AI is blocked until the owner
 * checks again. The caller settles the reservation once it has read the answer.
 */
export async function callModel({
  user,
  cfg,
  feature,
  body,
  reserve,
  now,
  fetcher,
  words,
  perFeatureDay,
  guard,
  onStream,
  signal,
}: {
  user: ScheduleUser;
  cfg: AiConfig;
  feature:
    | 'GRILL_ITEM'
    | 'LISTEN_ITEM'
    | 'AGENT_CHAT'
    | 'PREP_RESEARCH'
    | 'AGENT_MEMORY'
    | 'AGENT_LINE';
  body: unknown;
  reserve: number;
  now: Date;
  fetcher: Fetcher;
  words: CallWords;
  /** A daily cap on this feature's own calls (WI-100), checked inside the same lock. */
  perFeatureDay?: number;
  /** The caller's own check, inside the lock before the reservation (WI-160: prep docs a day). */
  guard?: (tx: Prisma.TransactionClient) => Promise<void>;
  /** WI-119: stream the answer and hand on its text as it is written. */
  onStream?: (e: StreamEvent) => void;
  /** WI-162 (audit U): the owner's Stop; what arrived before it is kept, ended "Stopped". */
  signal?: AbortSignal;
}) {
  const usage = await locked(user.id, async (tx) => {
    if (guard) await guard(tx);
    if (perFeatureDay) {
      const day = new Date(+now - 24 * 3600_000);
      const made = await tx.aiUsage.count({
        where: { userId: user.id, feature, createdAt: { gte: day } },
      });
      if (made >= perFeatureDay)
        throw new AiRefusal(words.tooMany ?? 'Enough for today.');
    }
    if (words.tooMany) {
      // Ask Rumi counts owner messages and prep docs count docs instead, so their calls
      // never use up these limits.
      const hour = new Date(+now - 3600_000),
        day = new Date(+now - 24 * 3600_000);
      const scope = {
        userId: user.id,
        feature: {
          notIn: [
            'AGENT_CHAT' as const,
            'PREP_RESEARCH' as const,
            'AGENT_MEMORY' as const,
            'AGENT_LINE' as const,
          ],
        },
      };
      const [lastHour, lastDay] = await Promise.all([
        tx.aiUsage.count({ where: { ...scope, createdAt: { gte: hour } } }),
        tx.aiUsage.count({ where: { ...scope, createdAt: { gte: day } } }),
      ]);
      if (lastHour >= RATE.hour || lastDay >= RATE.day)
        throw new AiRefusal(words.tooMany);
    }
    const [spend, limit] = await Promise.all([
      monthSpend(tx, user, now),
      monthlyLimit(tx, user.id),
    ]);
    if (!withinLimit(spend.spent, reserve, limit))
      throw new AiRefusal(words.budgetUsed(spend.resetDay));
    return tx.aiUsage.create({
      data: {
        userId: user.id,
        feature,
        model: MODEL,
        provider: ENDPOINT,
        costMicros: reserve,
        createdAt: now,
      },
    });
  });
  const started = Date.now();
  let answer: ModelAnswer;
  // WI-162: a streamed call has three clocks (first chunk, idle, total); the rest keep one.
  const clock = onStream ? streamClock(STREAM_CLOCKS) : null;
  try {
    const res = await fetcher(`${cfg.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.apiKey}`,
        'Content-Type': 'application/json',
        'X-Title': 'Silsila',
      },
      body: JSON.stringify(
        onStream ? { ...(body as object), stream: true } : body,
      ),
      signal: AbortSignal.any([
        clock?.signal ?? AbortSignal.timeout(TIMEOUT_MS),
        ...(signal ? [signal] : []),
      ]),
    });
    if (!res.ok) throw new AiUnavailable(`HTTP ${res.status}`);
    if (onStream && res.body) {
      const reader = streamReader(PROVIDER_NAME, onStream);
      const decoder = new TextDecoder();
      const stream = res.body.getReader();
      let buffer = '';
      try {
        for (;;) {
          const { value, done } = await stream.read();
          clock?.beat();
          if (value) buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() ?? '';
          for (const l of lines) reader.line(l);
          if (done) break;
        }
        if (buffer) reader.line(buffer);
        answer = reader.answer() as ModelAnswer;
      } catch (error) {
        // WI-162: the stream died after the owner watched text arrive. That text is kept as a
        // cut answer, ended by the clock or the error that stopped it; without text it fails.
        const partial = reader.answer() as ModelAnswer;
        const text = partial.choices?.[0]?.message?.content;
        if (
          typeof text !== 'string' ||
          !text ||
          partial.provider !== PROVIDER_NAME
        )
          throw error;
        answer = {
          ...partial,
          choices: [
            {
              ...partial.choices![0],
              finish_reason: signal?.aborted
                ? 'Stopped'
                : (clock?.reason ??
                  (error instanceof Error ? error.name : 'StreamError')),
            },
          ],
        };
      }
    } else answer = await res.json();
  } catch (error) {
    clock?.done();
    // WI-162: a streamed call stopped by its clock may still have been billed, and its usage
    // line never came: the reservation is kept and the failure says so (ARCH-12).
    // The owner's Stop is the same: the call may have been billed before it was stopped.
    const stopped = !!signal?.aborted;
    const timedOut = !!clock?.reason || stopped;
    await settle(usage.id, {
      outcome: 'FAILED',
      costMicros: timedOut ? reserve : 0,
      durationMs: Date.now() - started,
      // "HTTP 404" from the check above, else the error's class ("TimeoutError", or the
      // stream clock that ran out: "NoFirstChunk NoUsage").
      failure: (
        (stopped
          ? 'Stopped'
          : error instanceof AiUnavailable
            ? error.message
            : error instanceof Error
              ? error.name
              : 'Error') + (timedOut ? ' NoUsage' : '')
      ).slice(0, 60),
    });
    console.error(
      `${words.log} failed`,
      error instanceof Error ? error.name : 'Error',
    );
    throw new AiUnavailable(words.unavailable);
  }
  clock?.done();
  // WI-162 (ARCH-12): a streamed call cut before its usage line arrived cost something; the
  // ledger keeps the reservation (an upper bound) and says it was estimated.
  const cost = {
    ...costMicros(answer.usage),
    ...(onStream && !answer.usage ? { micros: reserve, estimated: true } : {}),
  };
  const durationMs = Date.now() - started;
  if (answer.provider !== PROVIDER_NAME) {
    // Answered outside the pinned endpoint: count it, block AI until the owner checks again.
    await settle(usage.id, {
      outcome: 'FAILED',
      costMicros: cost.micros,
      inputTokens: cost.input,
      outputTokens: cost.output,
      durationMs,
      failure: 'ProviderMismatch',
    });
    await applyCheck(
      user.id,
      {
        ok: false,
        reason: 'A request was answered outside the pinned endpoint',
      },
      false,
      now,
    );
    console.error(`${words.log} failed ProviderMismatch`);
    throw new AiUnavailable(words.unavailable);
  }
  return { usageId: usage.id, answer, cost, durationMs };
}

/**
 * One AI answer in a strict format, shared by Grill Me (WI-031) and Listen (WI-037). (The
 * problem hints of WI-032 used it too until WI-038 removed them.) Each call goes through
 * `callModel`; a malformed answer gets one retry (a cut-off one is asked again, briefly).
 * Nothing of the prompt or the answer is stored.
 */
export async function ask<T>({
  user,
  cfg,
  feature,
  messages,
  format,
  read,
  now,
  fetcher,
  failure = 'Couldn’t build a useful ladder for this item. Try again later.',
  words = GRILL_WORDS,
  perFeatureDay,
}: {
  user: ScheduleUser;
  cfg: AiConfig;
  feature:
    | 'GRILL_ITEM'
    | 'LISTEN_ITEM'
    | 'PREP_RESEARCH'
    | 'AGENT_MEMORY'
    | 'AGENT_LINE';
  messages: Message[];
  format: OutputFormat;
  read: (
    content: unknown,
  ) => { ok: true; value: T } | { ok: false; issues: string; codes: string };
  now: Date;
  fetcher: Fetcher;
  /** What the owner reads when both answers were unusable. */
  failure?: string;
  /** Refusals and log lines: Grill Me's unless a feature brings its own (WI-042). */
  words?: CallWords;
  perFeatureDay?: number;
}): Promise<T> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const { usageId, answer, cost, durationMs } = await callModel({
      user,
      cfg,
      feature,
      body: requestBody(messages, format),
      reserve: reservationMicros(messages, format.maxTokens),
      now,
      fetcher,
      words,
      perFeatureDay,
    });
    const content = answer.choices?.[0]?.message?.content;
    const result = read(content);
    await settle(usageId, {
      ...(result.ok
        ? {}
        : {
            failure:
              answer.choices?.[0]?.finish_reason === 'length'
                ? 'CutOff'
                : `rule ${result.codes}`.slice(0, 60),
          }),
      outcome: result.ok ? 'OK' : 'FAILED',
      costMicros: cost.micros,
      inputTokens: cost.input,
      outputTokens: cost.output,
      durationMs,
    });
    if (result.ok) {
      console.info(
        `[study] grill made ${JSON.stringify({ model: MODEL, provider: ENDPOINT, tokens: cost.input + cost.output, ms: durationMs })}`,
      );
      return result.value;
    }
    const cutOff = answer.choices?.[0]?.finish_reason === 'length';
    console.error(
      `[study] grill failed ${cutOff ? 'CutOff' : `InvalidLadder ${result.codes}`}`,
    );
    // The rejected answer is never sent back: the retry asks again, saying what to fix.
    messages.push({
      role: 'user',
      content: cutOff
        ? (format.brief ?? BRIEF_RETRY)
        : `Your previous answer did not match the rules: ${result.issues}. Answer again from the start, following every rule, and return only the JSON object.`,
    });
  }
  throw new AiUnavailable(failure);
}

/** Grill Me on one roadmap item (WI-031): the owner's ticked fields, five rungs back. */
export async function grill(
  user: ScheduleUser,
  itemId: string,
  ticks: Ticks,
  now = new Date(),
  fetcher: Fetcher = fetch,
): Promise<Ladder> {
  const cfg = aiConfig();
  if (!cfg) throw new AiRefusal(UNAVAILABLE);
  const item = await db().roadmapItem.findFirst({
    where: { id: itemId, userId: user.id },
    include: { roadmap: { select: { title: true, studyAi: true } } },
  });
  if (!item)
    throw new AiRefusal('This item no longer exists. Reload the page.');
  if (!item.roadmap.studyAi)
    throw new AiRefusal('Study AI is off for this roadmap.');
  if (isTestNamed(item.title, item.roadmap.title))
    throw new AiRefusal('Quiz me skips test records.');
  await ready(user, cfg, now, fetcher);
  const payload = studyInput(item, ticks);
  if (!hasSubstance(payload))
    throw new AiRefusal(
      'Add a scope or “done when” line for better questions.',
    );
  return ask({
    user,
    cfg,
    feature: 'GRILL_ITEM',
    messages: firstMessages(payload),
    format: LADDER_FORMAT,
    read: (c) => {
      const r = readLadder(c);
      return r.ok ? { ok: true, value: r.ladder } : r;
    },
    now,
    fetcher,
  });
}

export const cardInput = z.object({
  itemId: z.string().min(1),
  question: z.string().trim().min(8).max(300),
  change: z.string().trim().max(160).optional().default(''),
  points: z.array(z.string().trim().min(2).max(220)).min(3).max(5),
});
/** Keep as card: the owner's chosen rung becomes a revision card on the item. */
export async function keepCard(user: ScheduleUser, raw: unknown) {
  const input = cardInput.parse(raw);
  const item = await db().roadmapItem.findFirst({
    where: { id: input.itemId, userId: user.id },
    select: { id: true },
  });
  if (!item) throw new Error('This item no longer exists. Reload the page.');
  const existing = await db().revisionCard.findUnique({
    where: {
      roadmapItemId_question: {
        roadmapItemId: item.id,
        question: input.question,
      },
    },
  });
  if (existing) return { card: existing, created: false };
  const card = await db().revisionCard.create({
    data: {
      userId: user.id,
      roadmapItemId: item.id,
      question: input.question,
      change: input.change || null,
      points: input.points,
    },
  });
  return { card, created: true };
}
export async function removeCard(user: ScheduleUser, id: string) {
  const card = await db().revisionCard.findFirst({
    where: { id, userId: user.id },
  });
  if (!card) throw new Error('This card was already removed.');
  await db().revisionCard.delete({ where: { id: card.id } });
  return card;
}
