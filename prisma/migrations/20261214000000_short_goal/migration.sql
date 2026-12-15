-- WI-178: a short-term goal beside the long-term one (the active Target), the owner's choice of
-- 2026-12-14. Expand-only: one nullable column on "User" and its foreign key; nothing is dropped,
-- renamed or rewritten, so the release before this one keeps working on the migrated database.

-- AlterTable
ALTER TABLE "User" ADD COLUMN "shortGoalId" TEXT;

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_shortGoalId_fkey" FOREIGN KEY ("shortGoalId") REFERENCES "Goal"("id") ON DELETE SET NULL ON UPDATE CASCADE;
