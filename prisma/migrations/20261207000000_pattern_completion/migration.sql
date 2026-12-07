-- WI-155 (ADR-038): a Practice pattern the owner marked complete. Additive: nothing is dropped
-- or rewritten, so the previous release runs against the migrated database.
CREATE TABLE "PatternCompletion" (
    "userId" TEXT NOT NULL,
    "topicId" TEXT NOT NULL,
    "completedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PatternCompletion_pkey" PRIMARY KEY ("userId","topicId")
);

ALTER TABLE "PatternCompletion" ADD CONSTRAINT "PatternCompletion_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PatternCompletion" ADD CONSTRAINT "PatternCompletion_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "DsaTopic"("id") ON DELETE CASCADE ON UPDATE CASCADE;
