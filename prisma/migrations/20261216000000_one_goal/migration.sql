-- WI-180: a routine is one goal of its week, and a goal moves to a later day once. Expand only:
-- two nullable columns and a partial unique index; the release before it never reads them.
ALTER TABLE "WeeklyPriority" ADD COLUMN "routineKey" TEXT;
ALTER TABLE "WeeklyPriority" ADD COLUMN "movedFrom" DATE;

-- One goal a routine a week.
CREATE UNIQUE INDEX "week_goal_routine_unique"
  ON "WeeklyPriority" ("userId", "weekStart", "routineKey")
  WHERE "routineKey" IS NOT NULL;
