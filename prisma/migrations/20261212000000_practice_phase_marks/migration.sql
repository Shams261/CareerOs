-- WI-168: Practice's Start and Mark done per phase. A pattern is one shared "DsaTopic" across
-- the three phases; the owner's marks now name the pattern in a phase.
--
-- Safe for the release before it, which runs against this database while the deploy rolls
-- out: nothing is dropped or renamed. "User"."currentDsaPhase" is a new nullable column (null
-- with a "currentDsaTopicId" is the phase where that pattern is worked, the old rule).
-- "PatternCompletion" keeps its rows and gains "phase" with a default, so the old release's
-- Mark done (Prisma's upsert: a SELECT by "userId" and "topicId", then an INSERT without the
-- phase) still writes a row, and its reads by "userId" and "topicId" still find one.

-- AlterTable
ALTER TABLE "User" ADD COLUMN "currentDsaPhase" "DsaPhase";

-- AlterTable: every existing mark reads Essentials until it is expanded below.
ALTER TABLE "PatternCompletion" ADD COLUMN "phase" "DsaPhase" NOT NULL DEFAULT 'ESSENTIALS';
ALTER TABLE "PatternCompletion" DROP CONSTRAINT "PatternCompletion_pkey";
ALTER TABLE "PatternCompletion" ADD CONSTRAINT "PatternCompletion_pkey" PRIMARY KEY ("userId", "topicId", "phase");

-- The phases each marked pattern is shown in, for its owner: the phases of the owner's active
-- (not hidden), classified problems of that pattern, and the phase of the pattern's lessons in
-- the owner's DSA curriculum (the manifest's: Practical Coding and Code Review & Bug Squash
-- are Advanced, every other pattern's lessons are Essentials).
CREATE TEMP TABLE "wi168_shown" AS
SELECT DISTINCT p."userId", p."topicId", p."phase"
FROM "DsaProblem" p
JOIN "PatternCompletion" c ON c."userId" = p."userId" AND c."topicId" = p."topicId"
WHERE p."hiddenAt" IS NULL AND p."phase" IS NOT NULL
UNION
SELECT DISTINCT i."userId", i."dsaTopicId",
  CASE WHEN t."name" IN ('Practical Coding', 'Code Review & Bug Squash')
    THEN 'ADVANCED'::"DsaPhase" ELSE 'ESSENTIALS'::"DsaPhase" END
FROM "RoadmapItem" i
JOIN "Roadmap" r ON r."id" = i."roadmapId" AND r."userId" = i."userId" AND r."key" = 'dsa-patterns'
JOIN "DsaTopic" t ON t."id" = i."dsaTopicId"
JOIN "PatternCompletion" c ON c."userId" = i."userId" AND c."topicId" = i."dsaTopicId"
WHERE i."practiceRole" IS NOT NULL AND i."practiceRole" <> 'QUESTION';

-- One mark per phase the pattern is shown in, each keeping the date it was marked.
INSERT INTO "PatternCompletion" ("userId", "topicId", "phase", "completedAt")
SELECT s."userId", s."topicId", s."phase", c."completedAt"
FROM "wi168_shown" s
JOIN "PatternCompletion" c ON c."userId" = s."userId" AND c."topicId" = s."topicId" AND c."phase" = 'ESSENTIALS'
ON CONFLICT ("userId", "topicId", "phase") DO NOTHING;

-- The Essentials row stands for the old mark only where the pattern is shown in Essentials or
-- nowhere: a pattern shown only in other phases keeps its marks there.
DELETE FROM "PatternCompletion" c
WHERE c."phase" = 'ESSENTIALS'
  AND EXISTS (SELECT 1 FROM "wi168_shown" s WHERE s."userId" = c."userId" AND s."topicId" = c."topicId")
  AND NOT EXISTS (SELECT 1 FROM "wi168_shown" s WHERE s."userId" = c."userId" AND s."topicId" = c."topicId" AND s."phase" = 'ESSENTIALS');

DROP TABLE "wi168_shown";
