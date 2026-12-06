-- WI-153: the four reminders' switches, and Practice and Jobs as optional areas.
ALTER TABLE "User"
  ADD COLUMN "remindPlan" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "remindGoal" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "remindWrap" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "practiceOn" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "jobsOn" BOOLEAN NOT NULL DEFAULT true;

-- The existing workspace keeps what it chose: Rumi's reminders on or off as one switch before.
UPDATE "User"
SET "remindPlan" = "rumiReminders",
    "remindGoal" = "rumiReminders",
    "remindWrap" = "rumiReminders";
