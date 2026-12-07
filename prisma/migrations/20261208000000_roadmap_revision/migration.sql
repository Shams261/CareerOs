-- WI-159 (ADR-040): revision on a roadmap is the owner's choice, per roadmap, and uses Practice's
-- manual ladder. Additive: three columns with defaults; nothing is rewritten, so the previous
-- release runs against the migrated database. No roadmap is switched on here.
ALTER TABLE "Roadmap" ADD COLUMN "revisionOn" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "RoadmapItem" ADD COLUMN "revisionStartedOn" DATE,
ADD COLUMN "revisionOutcomes" TEXT[] NOT NULL DEFAULT '{}';
