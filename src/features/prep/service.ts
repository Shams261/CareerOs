import 'server-only';
/**
 * Interview prep docs (WI-042, ADR-024). Runs outside the chat loop and has no write tools:
 * code-built searches through the web plugin (Exa) on the pinned endpoint, then one writing
 * call that sees the research notes, the cited sources and the owner's own study items. Only
 * a checked doc is stored. Covered by tests/prep-database.test.ts.
 */
import type { Prisma } from '@/generated/prisma/client';
import { db } from '@/server/db';
import { aiConfig } from '@/lib/env';
import { dayKey, shortDate } from '@/lib/time';
import { isTestNamed } from '@/lib/test-data';
import type { ScheduleUser } from '@/server/lock';
import {
  AiRefusal,
  AiUnavailable,
  ask,
  callModel,
  ready,
  settle,
  type CallWords,
  type Fetcher,
} from '@/features/ai/service';
import { AGENT_NAME } from '@/features/agent/constants';
import {
  citedSources,
  collectSources,
  DOCS_PER_DAY,
  estimateMicros,
  PREP_FORMAT,
  prepMessages,
  readPrepDoc,
  storedPrepDoc,
  SEARCH_RESERVE_MICROS,
  searchBody,
  searchQueries,
  sourceKey,
  type PrepDoc,
  type PrepInput,
  type Source,
} from './domain';
import { aiPolicyLabel, isFormat, typeText } from '@/features/jobs/formats';
import { randomUUID } from 'node:crypto';
import { saveFormats, scheduleRound } from '@/features/jobs/service';
import {
  INVITE_FORMAT,
  inviteMessages,
  readInvite,
  roundEnd,
  type Invite,
  type InviteRound,
} from './invite';

export const UNAVAILABLE = `${AGENT_NAME} couldn’t prepare this right now.`;
const WORDS: CallWords = {
  unavailable: UNAVAILABLE,
  budgetUsed: (day) =>
    `Your monthly AI limit is reached. ${AGENT_NAME} returns on ${shortDate(day)}, or raise the limit in Settings.`,
  log: '[prep] doc',
};

/** The application and what a doc would use, owner-scoped; the job description only on request. */
async function material(user: ScheduleUser, applicationId: string, now: Date) {
  const app = await db().jobApplication.findFirst({
    where: { id: applicationId, userId: user.id },
    select: {
      id: true,
      company: true,
      role: true,
      jobUrl: true,
      jobDescription: true,
      formats: true,
      rounds: {
        where: { status: 'SCHEDULED' },
        orderBy: { scheduledStart: 'asc' },
        select: {
          title: true,
          type: true,
          aiPolicy: true,
          scheduledStart: true,
        },
      },
    },
  });
  if (!app) throw new AiRefusal('This application no longer exists.');
  if (isTestNamed(app.company, app.role))
    throw new AiRefusal(`${AGENT_NAME} skips test records.`);
  const [items, problems] = await Promise.all([
    db().roadmapItem.findMany({
      where: {
        userId: user.id,
        roadmap: { studyAi: true, archivedAt: null },
      },
      orderBy: [{ status: 'asc' }, { priority: 'asc' }, { ordering: 'asc' }],
      take: 120,
      select: {
        id: true,
        title: true,
        status: true,
        roadmap: { select: { title: true } },
      },
    }),
    db().dsaProblem.findMany({
      where: { userId: user.id, hiddenAt: null },
      orderBy: [{ confidence: 'asc' }, { lastAttemptedAt: 'asc' }],
      take: 80,
      select: {
        id: true,
        title: true,
        confidence: true,
        topic: { select: { name: true } },
      },
    }),
  ]);
  const upcoming = app.rounds.filter((r) => r.scheduledStart >= now);
  return {
    app,
    rounds: (upcoming.length ? upcoming : app.rounds).map((r) => ({
      title: r.title,
      type: r.type,
      on: dayKey(r.scheduledStart, user.timezone),
      ...(r.aiPolicy !== 'UNKNOWN' ? { ai: aiPolicyLabel[r.aiPolicy] } : {}),
    })),
    // The formats ticked on the application (WI-047), in the owner's words.
    formats: app.formats.map(typeText),
    // Not-done items first, so the doc points at what is left.
    roadmap: items
      .filter((i) => !isTestNamed(i.title, i.roadmap.title))
      .sort((a, b) => Number(a.status === 'DONE') - Number(b.status === 'DONE'))
      .map((i) => ({
        id: i.id,
        title: i.title,
        roadmap: i.roadmap.title,
        done: i.status === 'DONE',
      })),
    problems: problems
      .filter((p) => !isTestNamed(p.title))
      .map((p) => ({
        id: p.id,
        title: p.title,
        topic: p.topic.name,
        confidence: p.confidence.toLowerCase(),
      })),
  };
}

/** What Prepare with Rumi shows before anything is sent. */
export async function prepPreview(
  user: ScheduleUser,
  applicationId: string,
  now = new Date(),
) {
  const m = await material(user, applicationId, now);
  const queries = searchQueries({
    company: m.app.company,
    role: m.app.role,
    roundTypes: [...m.rounds.map((r) => r.type), ...m.app.formats],
  });
  return {
    queries,
    rounds: m.rounds.length,
    roadmapItems: Math.min(m.roadmap.length, 60),
    problems: Math.min(m.problems.length, 40),
    hasJobDescription: !!m.app.jobDescription?.trim(),
    estimateMicros: estimateMicros(queries.length),
  };
}

const hostOf = (url: string | null) => {
  try {
    return url ? new URL(url).hostname : undefined;
  } catch {
    return undefined;
  }
};

/**
 * Prepare with Rumi: the searches, then the doc. A search that fails is left out; fewer than
 * two answering searches, or fewer than two sources, writes nothing. The doc keeps only
 * sourced points and the owner's real items (`readPrepDoc`).
 */
export async function writePrepDoc(
  user: ScheduleUser,
  input: {
    applicationId: string;
    jobDescription: boolean;
    /** From an invite the owner pasted (WI-105): topics from the fixed list, and its rounds. */
    invite?: Invite;
  },
  now = new Date(),
  fetcher: Fetcher = fetch,
) {
  const cfg = aiConfig();
  if (!cfg) throw new AiRefusal(UNAVAILABLE);
  await ready(user, cfg, now, fetcher, { requireEnabled: false });
  const tooMany = `${AGENT_NAME} writes up to ${DOCS_PER_DAY} prep docs a day. Try again tomorrow.`;
  const day = new Date(+now - 24 * 3600_000);
  // A doc's own calls share its start instant (`now`); another doc still being written has a
  // call waiting (PENDING) under a different one.
  const docsMade = async (
    tx: Prisma.TransactionClient | ReturnType<typeof db>,
  ) => {
    const [docs, writing] = await Promise.all([
      tx.interviewPrepDoc.count({
        where: { userId: user.id, createdAt: { gte: day } },
      }),
      tx.aiUsage.findMany({
        where: {
          userId: user.id,
          feature: 'PREP_RESEARCH',
          outcome: 'PENDING',
          createdAt: { gte: new Date(+now - 15 * 60_000), not: now },
        },
        distinct: ['createdAt'],
        select: { createdAt: true },
      }),
    ]);
    return docs + writing.length;
  };
  if ((await docsMade(db())) >= DOCS_PER_DAY) throw new AiRefusal(tooMany);
  // WI-160 (ARCH-11): checked again inside the owner lock with each search's reservation, so
  // two docs started together from two tabs cannot both pass the count.
  const guard = async (tx: Prisma.TransactionClient) => {
    if ((await docsMade(tx)) >= DOCS_PER_DAY) throw new AiRefusal(tooMany);
  };
  const m = await material(user, input.applicationId, now);
  const queries = searchQueries({
    company: m.app.company,
    role: m.app.role,
    roundTypes: [
      ...m.rounds.map((r) => r.type),
      ...m.app.formats,
      ...(input.invite?.rounds.map((r) => r.type) ?? []),
    ],
    topics: input.invite?.topics,
  });
  const started = Date.now();
  const results = await Promise.allSettled(
    queries.map(async (query) => {
      const { usageId, answer, cost, durationMs } = await callModel({
        user,
        cfg,
        feature: 'PREP_RESEARCH',
        body: searchBody(query),
        reserve: SEARCH_RESERVE_MICROS,
        now,
        fetcher,
        words: WORDS,
        guard,
      });
      const message = answer.choices?.[0]?.message;
      const text =
        typeof message?.content === 'string' ? message.content.trim() : '';
      const annotations = Array.isArray(message?.annotations)
        ? (message.annotations as unknown[])
        : [];
      await settle(usageId, {
        outcome: text ? 'OK' : 'FAILED',
        costMicros: cost.micros,
        inputTokens: cost.input,
        outputTokens: cost.output,
        durationMs,
      });
      return { query, text: text.slice(0, 1500), annotations };
    }),
  );
  // A doc started at the same time took the day's last place: this one stops here.
  const refused = results.find(
    (r) => r.status === 'rejected' && (r.reason as Error)?.message === tooMany,
  );
  if (refused) throw (refused as PromiseRejectedResult).reason;
  // Answered outside the pinned endpoint during a search: AI is blocked, nothing is written.
  const setting = await db().aiSetting.findUnique({
    where: { userId: user.id },
  });
  if (setting?.blockedAt) throw new AiUnavailable(UNAVAILABLE);
  const found = results.flatMap((r) =>
    r.status === 'fulfilled' && r.value.text ? [r.value] : [],
  );
  const sources = collectSources(
    found.flatMap((f) => f.annotations),
    m.app.company,
    hostOf(m.app.jobUrl),
  );
  if (found.length < 2 || sources.length < 2) {
    console.error(
      `[prep] doc failed ${JSON.stringify({ searches: found.length, sources: sources.length })}`,
    );
    throw new AiUnavailable(
      `The searches found too little about ${m.app.company}’s interview to write a doc.`,
    );
  }
  const idOf = new Map(sources.map((s) => [s.url, s.id]));
  const prep: PrepInput = {
    company: m.app.company,
    role: m.app.role,
    rounds: m.rounds,
    formats: m.formats,
    notes: found.map((f) => ({
      query: f.query,
      text: f.text,
      sources: [
        ...new Set(
          f.annotations.flatMap((a) => {
            const id = idOf.get(sourceKey(a) ?? '');
            return id ? [id] : [];
          }),
        ),
      ],
    })),
    sources,
    roadmap: m.roadmap,
    problems: m.problems,
    jobDescription: input.jobDescription ? m.app.jobDescription : null,
    inviteTopics: input.invite?.topics,
  };
  const doc = await ask<PrepDoc>({
    user,
    cfg,
    feature: 'PREP_RESEARCH',
    messages: prepMessages(prep),
    format: PREP_FORMAT,
    read: (c) => readPrepDoc(c, prep),
    now,
    fetcher,
    failure: `${AGENT_NAME} couldn’t write a grounded doc from what the searches found.`,
    words: WORDS,
  });
  const cost = await db().aiUsage.aggregate({
    where: { userId: user.id, feature: 'PREP_RESEARCH', createdAt: now },
    _sum: { costMicros: true },
  });
  const cited = citedSources(doc, sources);
  const saved = await db().interviewPrepDoc.create({
    data: {
      userId: user.id,
      applicationId: m.app.id,
      company: m.app.company,
      role: m.app.role,
      queries,
      usedJobDescription: !!prep.jobDescription,
      // The invite's rounds and topics travel with the doc; the invite text never does.
      content: (input.invite
        ? {
            ...doc,
            invite: {
              topics: input.invite.topics,
              rounds: input.invite.rounds.map((r) => ({
                type: r.type,
                date: r.date,
              })),
            },
          }
        : doc) as unknown as Prisma.InputJsonValue,
      sources: cited as unknown as Prisma.InputJsonValue,
      costMicros: cost._sum.costMicros ?? 0,
      createdAt: now,
    },
  });
  console.info(
    `[prep] doc made ${JSON.stringify({ searches: found.length, sources: cited.length, official: cited.filter((s) => s.official).length, ms: Date.now() - started })}`,
  );
  return saved;
}

/**
 * "I have the invite" (WI-105): one strict call reads only the pasted invite and returns the
 * rounds and topics it names. Nothing is stored; the page offers each round to add.
 */
export async function parseInvite(
  user: ScheduleUser,
  applicationId: string,
  text: string,
  now = new Date(),
  fetcher: Fetcher = fetch,
): Promise<Invite> {
  const cfg = aiConfig();
  if (!cfg) throw new AiRefusal(UNAVAILABLE);
  const app = await db().jobApplication.findFirst({
    where: { id: applicationId, userId: user.id },
    select: { id: true },
  });
  if (!app) throw new AiRefusal('This application no longer exists.');
  const invite = text.trim();
  if (invite.length < 20)
    throw new AiRefusal('Paste the invite email or message first.');
  await ready(user, cfg, now, fetcher, { requireEnabled: false });
  const today = dayKey(now, user.timezone);
  return ask<Invite>({
    user,
    cfg,
    feature: 'PREP_RESEARCH',
    messages: inviteMessages(invite, today),
    format: INVITE_FORMAT,
    read: (c) => readInvite(c, today),
    now,
    fetcher,
    failure: `${AGENT_NAME} couldn’t read this invite. Add the rounds by hand.`,
    words: WORDS,
  });
}

/** One round the invite named, added on the owner's press through the Jobs writer. */
export async function addInviteRound(
  user: ScheduleUser,
  applicationId: string,
  round: InviteRound,
  now = new Date(),
) {
  if (!round.date || !round.start)
    throw new Error('This round has no date and time; add it from Jobs.');
  return scheduleRound(
    user,
    {
      requestId: randomUUID(),
      applicationId,
      type: round.type,
      aiPolicy: round.aiPolicy,
      date: round.date,
      start: round.start,
      end: roundEnd(round.start, round.minutes),
      timezone: user.timezone,
    },
    now,
  );
}

/** The invite's practice formats ticked on the application, beside the ones already there. */
export async function tickInviteFormats(
  user: ScheduleUser,
  applicationId: string,
  types: string[],
) {
  const app = await db().jobApplication.findFirst({
    where: { id: applicationId, userId: user.id },
    select: { formats: true },
  });
  if (!app) throw new Error('This application no longer exists.');
  const formats = [...new Set([...app.formats, ...types.filter(isFormat)])];
  await saveFormats(user, { id: applicationId, formats });
  return formats.length - app.formats.length;
}

/** The docs for one application, newest first. */
export const prepDocs = (user: ScheduleUser, applicationId: string) =>
  db().interviewPrepDoc.findMany({
    where: { userId: user.id, applicationId },
    orderBy: { createdAt: 'desc' },
    select: { id: true, createdAt: true, usedJobDescription: true },
  });

export async function prepDoc(user: ScheduleUser, id: string) {
  const row = await db().interviewPrepDoc.findFirst({
    where: { id, userId: user.id },
  });
  if (!row) return null;
  return {
    ...row,
    doc: storedPrepDoc(row.content),
    // WI-168 (SEC-6): a stored source is drawn only with an https address, as it was collected.
    cited: (row.sources as unknown as Source[]).filter((s) => {
      try {
        return new URL(s.url).protocol === 'https:';
      } catch {
        return false;
      }
    }),
  };
}

export async function deletePrepDoc(user: ScheduleUser, id: string) {
  const row = await db().interviewPrepDoc.findFirst({
    where: { id, userId: user.id },
    select: { id: true, applicationId: true },
  });
  if (!row) throw new Error('This doc was already deleted.');
  await db().interviewPrepDoc.delete({ where: { id: row.id } });
  return row.applicationId;
}

/** For Rumi (WI-042): the latest doc per application, as topics and the seven-day plan. */
export async function latestPrepDocs(user: ScheduleUser) {
  const rows = await db().interviewPrepDoc.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: 'desc' },
    take: 10,
    select: {
      applicationId: true,
      company: true,
      role: true,
      createdAt: true,
      content: true,
    },
  });
  const latest = [
    ...new Map(rows.map((r) => [r.applicationId, r])).values(),
  ].slice(0, 3);
  return {
    docs: latest.map((r) => {
      const d = storedPrepDoc(r.content);
      return {
        company: r.company,
        role: r.role,
        written: dayKey(r.createdAt, user.timezone),
        topics: d.topics.map((t) => ({
          name: t.name,
          yourItems: t.links.map((l) => l.title),
        })),
        plan: d.plan.map((p) => ({
          day: p.day,
          focus: p.focus,
          yourItems: p.links.map((l) => l.title),
        })),
      };
    }),
  };
}
