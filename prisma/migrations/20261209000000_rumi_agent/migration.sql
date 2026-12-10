-- WI-162 (ADR-042): Rumi acts. Additive only: one enum value, nullable columns, two switches with
-- defaults and two indexes; nothing is rewritten, so the release before it runs against the
-- migrated database unchanged. Nothing reads the new columns until WI-162's code is live.

-- AlterEnum
-- The owner's one-off reminder. PostgreSQL 12+ adds an enum value inside the migration's
-- transaction as long as the value is not used in it (as in 20261028090000_interview_formats).
ALTER TYPE "NotificationType" ADD VALUE 'REMINDER';

-- AlterTable
-- requestId: the page's id for one question, so a repeat runs once. questionKey: the key of a
-- study question whose saved answer may be reused.
ALTER TABLE "AgentMessage" ADD COLUMN     "questionKey" TEXT,
ADD COLUMN     "requestId" TEXT;

-- AlterTable
-- The cached input tokens of a call (until now only in the server log).
ALTER TABLE "AiUsage" ADD COLUMN     "cachedTokens" INTEGER;

-- AlterTable
-- "Your reminders" (on, as the four other reminders are for a new workspace) and "Ask before
-- changing anything" (off).
ALTER TABLE "User" ADD COLUMN     "remindOwn" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "rumiAsksFirst" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "AgentMessage_userId_questionKey_idx" ON "AgentMessage"("userId", "questionKey");

-- CreateIndex
-- Null request ids (every message before WI-162 and every answer) never collide: PostgreSQL
-- treats NULLs as distinct in a unique index.
CREATE UNIQUE INDEX "AgentMessage_userId_requestId_key" ON "AgentMessage"("userId", "requestId");
