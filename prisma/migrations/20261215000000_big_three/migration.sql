-- WI-179: the week's Big 3. Expand only: one nullable column, a check and a partial unique
-- index; the release before it never reads or writes the column.
ALTER TABLE "WeeklyPriority" ADD COLUMN "bigRank" INTEGER;

ALTER TABLE "WeeklyPriority"
  ADD CONSTRAINT "week_goal_big_rank" CHECK ("bigRank" IS NULL OR "bigRank" BETWEEN 1 AND 3);

-- At most one goal a week holds each place among the Big 3.
CREATE UNIQUE INDEX "week_goal_big_rank_unique"
  ON "WeeklyPriority" ("userId", "weekStart", "bigRank")
  WHERE "bigRank" IS NOT NULL;
