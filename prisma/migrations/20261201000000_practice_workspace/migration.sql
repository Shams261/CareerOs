-- WI-147: Practice becomes the one DSA workspace. Expand-only: new enums, nullable columns,
-- defaults and indexes; no row is rewritten and nothing is dropped. The classification itself
-- is data (pnpm dsa:reconcile), never this migration.

-- A problem's phase, technique tags and place in the curriculum.
CREATE TYPE "DsaPhase" AS ENUM ('ESSENTIALS', 'VARIATIONS', 'ADVANCED');
ALTER TABLE "DsaProblem" ADD COLUMN "phase" "DsaPhase";
ALTER TABLE "DsaProblem" ADD COLUMN "techniques" TEXT[] DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "DsaProblem" ADD COLUMN "curriculumOrder" INTEGER;
CREATE INDEX "DsaProblem_userId_phase_idx" ON "DsaProblem"("userId", "phase");

-- A roadmap's stable identity and where it is presented (the reversible switch).
CREATE TYPE "RoadmapSurface" AS ENUM ('ROADMAP', 'PRACTICE');
ALTER TABLE "Roadmap" ADD COLUMN "key" TEXT;
ALTER TABLE "Roadmap" ADD COLUMN "surface" "RoadmapSurface" NOT NULL DEFAULT 'ROADMAP';
CREATE UNIQUE INDEX "Roadmap_userId_key_key" ON "Roadmap"("userId", "key");

-- What a DSA curriculum item is inside Practice.
CREATE TYPE "PracticeRole" AS ENUM ('CONCEPT', 'EXPLANATION', 'EXERCISE', 'QUESTION', 'REVISION', 'RESOURCE');
ALTER TABLE "RoadmapItem" ADD COLUMN "practiceRole" "PracticeRole";

-- A block may be for one problem or one lesson. Existing blocks stay as they are.
ALTER TABLE "TimeBlock" ADD COLUMN "dsaProblemId" TEXT;
ALTER TABLE "TimeBlock" ADD COLUMN "roadmapItemId" TEXT;
ALTER TABLE "TimeBlock" ADD CONSTRAINT "TimeBlock_dsaProblemId_fkey" FOREIGN KEY ("dsaProblemId") REFERENCES "DsaProblem"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "TimeBlock" ADD CONSTRAINT "TimeBlock_roadmapItemId_fkey" FOREIGN KEY ("roadmapItemId") REFERENCES "RoadmapItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "TimeBlock" ADD CONSTRAINT "time_block_one_target" CHECK (num_nonnulls("interviewRoundId", "dsaProblemId", "roadmapItemId") <= 1);
CREATE INDEX "TimeBlock_dsaProblemId_idx" ON "TimeBlock"("dsaProblemId");
CREATE INDEX "TimeBlock_roadmapItemId_idx" ON "TimeBlock"("roadmapItemId");
