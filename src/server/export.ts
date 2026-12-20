import 'server-only';
import type { Prisma } from '@/generated/prisma/client';
import { db } from './db';

const EXPORT_VERSION = 1;
/**
 * Owner data export (JSON). Contains CareerOS domain records only. Never included: encrypted
 * Google tokens, sync tokens, watch-channel secrets, push subscription keys, sessions, the
 * maintenance ledger, or calendar sync internals. Backups remain the recovery mechanism.
 */
export async function exportOwnerData(
  userId: string,
  now = new Date(),
  // WI-169: Start fresh keeps a sprint's export from inside the owner lock's transaction.
  client: Prisma.TransactionClient = db(),
) {
  const own = { where: { userId } };
  const blockOmit = {
    calendarEtag: true,
    calendarSyncedHash: true,
    calendarSyncError: true,
    calendarSyncAttempts: true,
    calendarRetryAt: true,
  } as const;
  const [
    user,
    goals,
    routines,
    plans,
    sessions,
    checkIns,
    problems,
    attempts,
    patternCompletions,
    roadmapPartMarks,
    subjects,
    topics,
    activities,
    resources,
    jobs,
    rounds,
    prep,
    jobActivities,
    reviews,
    weekGoals,
    preferences,
    notifications,
    calendar,
    roadmaps,
    quickNotes,
    studyNudges,
    revisionCards,
    aiSetting,
    aiUsage,
    agentConversations,
    agentMemories,
    agentSetting,
    prepDocs,
    noticedAnswers,
    streakBridges,
    sprints,
  ] = await Promise.all([
    client.user.findUniqueOrThrow({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        name: true,
        timezone: true,
        createdAt: true,
        dayPrint: true,
        // WI-164: what Settings holds for the owner, so a copy of the data says how the app
        // was set: the two areas, the five reminder switches, Rumi's "ask first", and the
        // active Target and the pattern in study.
        practiceOn: true,
        jobsOn: true,
        remindPlan: true,
        remindGoal: true,
        remindWrap: true,
        remindOwn: true,
        rumiAsksFirst: true,
        activeGoalId: true,
        // WI-178: the short-term goal beside it.
        shortGoalId: true,
        currentDsaTopicId: true,
        // WI-168: the phase of the pattern in study (null: where it is worked).
        currentDsaPhase: true,
        // WI-184: the roadmap part in study.
        currentRoadmapId: true,
        currentRoadmapPart: true,
        // WI-169: the sprint in progress (its first day and its length, when one was chosen).
        sprintStartedOn: true,
        sprintDays: true,
      },
    }),
    client.goal.findMany(own),
    client.routineBlock.findMany(own),
    client.dailyPlan.findMany({
      ...own,
      include: { blocks: { omit: blockOmit } },
      orderBy: { date: 'asc' },
    }),
    client.actualSession.findMany(own),
    client.dailyCheckIn.findMany(own),
    client.dsaProblem.findMany({
      ...own,
      include: { topic: { select: { name: true } } },
    }),
    client.dsaAttempt.findMany(own),
    // WI-155: the patterns the owner marked complete.
    client.patternCompletion.findMany(own),
    // WI-184: the roadmap parts the owner marked done.
    client.roadmapPartCompletion.findMany(own),
    client.learningSubject.findMany(own),
    client.learningTopic.findMany(own),
    client.learningActivity.findMany(own),
    client.resource.findMany(own),
    client.jobApplication.findMany(own),
    client.interviewRound.findMany(own),
    client.interviewPrepItem.findMany(own),
    client.jobActivity.findMany(own),
    client.weeklyReview.findMany(own),
    // WI-152: every week's goals (what a review called priorities) with their logged units.
    client.weekGoal.findMany({
      ...own,
      orderBy: [{ weekStart: 'asc' }, { ordering: 'asc' }],
      include: { entries: { orderBy: { createdAt: 'asc' } } },
    }),
    client.notificationPreference.findMany(own),
    client.notificationLog.findMany({
      ...own,
      select: {
        type: true,
        title: true,
        // WI-164: a reminder's words are the owner's own; without them it was a bare "Reminder".
        body: true,
        scheduledFor: true,
        sentAt: true,
        readAt: true,
        openedAt: true,
        feedback: true,
        createdAt: true,
      },
    }),
    client.calendarConnection.findUnique({
      where: { userId },
      select: {
        status: true,
        calendarName: true,
        accountEmail: true,
        excludedCategories: true,
        lastSuccessfulSyncAt: true,
      },
    }),
    client.roadmap.findMany({ ...own, include: { items: true } }),
    client.quickNote.findMany(own),
    client.studyNudgeSetting.findUnique({ where: { userId } }),
    client.revisionCard.findMany(own),
    client.aiSetting.findUnique({ where: { userId } }),
    // The ledger holds no prompt or answer: model, endpoint, tokens, cost and time only.
    client.aiUsage.findMany(own),
    // Ask Rumi (WI-040): the owner's conversations and "Rumi knows" lines.
    client.agentConversation.findMany({
      ...own,
      include: { messages: { orderBy: { createdAt: 'asc' } } },
      orderBy: { createdAt: 'asc' },
    }),
    client.agentMemory.findMany(own),
    // WI-138: Rumi's settings (notes on or off, line language, voice consent and language).
    client.agentSetting.findUnique({ where: { userId } }),
    // WI-042: prep docs with their cited sources.
    client.interviewPrepDoc.findMany({ ...own, orderBy: { createdAt: 'asc' } }),
    // WI-043: answers to "Rumi noticed" cards (kind, acted or dismissed).
    client.noticedAnswer.findMany(own),
    // WI-164: the streak's bridges (the only stored part of the streak, ADR-035).
    client.streakRepair.findMany({ ...own, orderBy: { day: 'asc' } }),
    // WI-169: the sprints kept at Start fresh, their summaries only. Each one's own export is
    // downloaded from its page; nesting it here would copy old exports into every new one.
    client.sprint.findMany({
      ...own,
      orderBy: { endedOn: 'asc' },
      select: {
        id: true,
        name: true,
        note: true,
        startedOn: true,
        endedOn: true,
        days: true,
        report: true,
        createdAt: true,
      },
    }),
  ]);
  return {
    format: 'careeros-export',
    version: EXPORT_VERSION,
    exportedAt: now.toISOString(),
    note: 'Instants are UTC ISO strings; calendar dates (DATE columns) are YYYY-MM-DD at 00:00Z.',
    user,
    goals,
    roadmaps,
    quickNotes,
    routines,
    dailyPlans: plans,
    actualSessions: sessions,
    dailyCheckIns: checkIns,
    dsa: { problems, attempts, patternCompletions },
    roadmapPartMarks,
    learning: {
      subjects,
      topics,
      activities,
      resources: resources.filter((r) => r.learningTopicId),
    },
    jobs: {
      applications: jobs,
      rounds,
      prepItems: prep,
      activities: jobActivities,
      resources: resources.filter((r) => r.jobApplicationId),
      prepDocs,
    },
    otherResources: resources.filter(
      (r) => !r.learningTopicId && !r.jobApplicationId,
    ),
    weeklyReviews: reviews,
    weekGoals,
    streakBridges,
    sprints,
    notificationPreferences: preferences,
    studyNudges,
    revisionCards,
    ai: { setting: aiSetting, usage: aiUsage },
    rumi: {
      conversations: agentConversations,
      knows: agentMemories,
      setting: agentSetting,
      noticed: noticedAnswers,
    },
    notifications,
    googleCalendar: calendar,
  };
}
