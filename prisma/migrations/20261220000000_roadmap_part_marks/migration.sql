-- WI-184: a roadmap part the owner pressed Start on (the current study) and the parts the owner
-- marked done, as Practice has for its patterns (ADR-038). Additive: nothing is dropped or
-- rewritten, so the previous release runs against the migrated database.
ALTER TABLE "User" ADD COLUMN "currentRoadmapId" TEXT,
ADD COLUMN "currentRoadmapPart" TEXT;

CREATE TABLE "RoadmapPartCompletion" (
    "userId" TEXT NOT NULL,
    "roadmapId" TEXT NOT NULL,
    "section" TEXT NOT NULL,
    "completedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RoadmapPartCompletion_pkey" PRIMARY KEY ("userId","roadmapId","section")
);

ALTER TABLE "RoadmapPartCompletion" ADD CONSTRAINT "RoadmapPartCompletion_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "RoadmapPartCompletion" ADD CONSTRAINT "RoadmapPartCompletion_roadmapId_fkey" FOREIGN KEY ("roadmapId") REFERENCES "Roadmap"("id") ON DELETE CASCADE ON UPDATE CASCADE;
