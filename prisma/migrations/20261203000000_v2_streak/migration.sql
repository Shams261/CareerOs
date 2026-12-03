-- WI-150 (ADR-035): the streak and Rumi's reminders. Expand-only: two columns with defaults
-- and one new table.
-- The streak itself is never stored; it is counted from sessions, attempts and completed items.
ALTER TABLE "User" ADD COLUMN "weeklyTarget" INTEGER NOT NULL DEFAULT 5,
    ADD COLUMN "rumiReminders" BOOLEAN NOT NULL DEFAULT false;

-- The owner asked for these reminders (2026-12-02): on for every existing workspace, off by
-- default for one created later.
UPDATE "User" SET "rumiReminders" = true;

CREATE TABLE "StreakRepair" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StreakRepair_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "StreakRepair_userId_day_key" ON "StreakRepair"("userId", "day");

ALTER TABLE "StreakRepair" ADD CONSTRAINT "StreakRepair_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Why an AI call failed, as a short code. The audit found Rumi's line failing with no reason kept.
ALTER TABLE "AiUsage" ADD COLUMN "failure" TEXT;
