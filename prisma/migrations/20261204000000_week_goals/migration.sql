-- WI-152 (ADR-036): Target, this week's goals, today's goals. Expand-only: new nullable columns,
-- columns with defaults, one new table, indexes, foreign keys and checks. Nothing is dropped or rewritten, and
-- the release before this one keeps working on the migrated database.
--
-- "WeeklyPriority" held the Weekly Review's priorities for the following week. It now holds
-- every goal of a week (the Prisma model is WeekGoal; the table keeps its name), so a goal is
-- never kept in two places.

-- A goal belongs to a week directly, not to a review.
ALTER TABLE "WeeklyPriority" ADD COLUMN "weekStart" DATE,
    ADD COLUMN "day" DATE,
    ADD COLUMN "listed" BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN "durationMinutes" INTEGER,
    ADD COLUMN "startCount" INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN "dsaProblemId" TEXT,
    ADD COLUMN "roadmapItemId" TEXT,
    ADD COLUMN "independent" BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN "settledAt" TIMESTAMPTZ(3),
    ADD COLUMN "carriedFromId" TEXT,
    ALTER COLUMN "reviewId" DROP NOT NULL;

-- A priority chosen in the review of one week was for the week after it.
UPDATE "WeeklyPriority" p
SET "weekStart" = r."weekStart" + 7
FROM "WeeklyReview" r
WHERE r."id" = p."reviewId" AND p."weekStart" IS NULL;

-- A block can be an occurrence of a week's goal.
ALTER TABLE "TimeBlock" ADD COLUMN "weekGoalId" TEXT;

-- Work logged on a goal on one day ("2 of 5 questions"). Append-only.
CREATE TABLE "WeekGoalEntry" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "weekGoalId" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "count" INTEGER NOT NULL,
    "requestId" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WeekGoalEntry_pkey" PRIMARY KEY ("id")
);

-- The Target the owner chose as active.
ALTER TABLE "User" ADD COLUMN "activeGoalId" TEXT;

CREATE INDEX "TimeBlock_weekGoalId_idx" ON "TimeBlock"("weekGoalId");
CREATE UNIQUE INDEX "WeekGoalEntry_userId_requestId_key" ON "WeekGoalEntry"("userId", "requestId");
CREATE INDEX "WeekGoalEntry_weekGoalId_day_idx" ON "WeekGoalEntry"("weekGoalId", "day");
CREATE INDEX "WeekGoalEntry_userId_day_idx" ON "WeekGoalEntry"("userId", "day");
CREATE UNIQUE INDEX "WeeklyPriority_carriedFromId_key" ON "WeeklyPriority"("carriedFromId");
CREATE INDEX "WeeklyPriority_userId_weekStart_ordering_idx" ON "WeeklyPriority"("userId", "weekStart", "ordering");
CREATE INDEX "WeeklyPriority_dsaProblemId_idx" ON "WeeklyPriority"("dsaProblemId");
CREATE INDEX "WeeklyPriority_roadmapItemId_idx" ON "WeeklyPriority"("roadmapItemId");
-- One goal a week for a problem or a roadmap item (NULLs are distinct, so typed goals pass).
CREATE UNIQUE INDEX "WeeklyPriority_userId_weekStart_dsaProblemId_key" ON "WeeklyPriority"("userId", "weekStart", "dsaProblemId");
CREATE UNIQUE INDEX "WeeklyPriority_userId_weekStart_roadmapItemId_key" ON "WeeklyPriority"("userId", "weekStart", "roadmapItemId");

ALTER TABLE "User" ADD CONSTRAINT "User_activeGoalId_fkey" FOREIGN KEY ("activeGoalId") REFERENCES "Goal"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "TimeBlock" ADD CONSTRAINT "TimeBlock_weekGoalId_fkey" FOREIGN KEY ("weekGoalId") REFERENCES "WeeklyPriority"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "WeeklyPriority" ADD CONSTRAINT "WeeklyPriority_dsaProblemId_fkey" FOREIGN KEY ("dsaProblemId") REFERENCES "DsaProblem"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "WeeklyPriority" ADD CONSTRAINT "WeeklyPriority_roadmapItemId_fkey" FOREIGN KEY ("roadmapItemId") REFERENCES "RoadmapItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "WeekGoalEntry" ADD CONSTRAINT "WeekGoalEntry_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "WeekGoalEntry" ADD CONSTRAINT "WeekGoalEntry_weekGoalId_fkey" FOREIGN KEY ("weekGoalId") REFERENCES "WeeklyPriority"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "WeeklyPriority" ADD CONSTRAINT "WeeklyPriority_carriedFromId_fkey" FOREIGN KEY ("carriedFromId") REFERENCES "WeeklyPriority"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Rules the application also checks, held by the database as well.
ALTER TABLE "WeeklyPriority"
    ADD CONSTRAINT "week_goal_one_link" CHECK (num_nonnulls("dsaProblemId", "roadmapItemId") <= 1),
    ADD CONSTRAINT "week_goal_monday" CHECK ("weekStart" IS NULL OR EXTRACT(ISODOW FROM "weekStart") = 1),
    ADD CONSTRAINT "week_goal_day_in_week" CHECK (
        "day" IS NULL OR ("weekStart" IS NOT NULL AND "day" >= "weekStart" AND "day" < "weekStart" + 7)
    ),
    ADD CONSTRAINT "week_goal_start_count" CHECK ("startCount" >= 0);
ALTER TABLE "WeekGoalEntry"
    ADD CONSTRAINT "week_goal_entry_count" CHECK ("count" > 0);
