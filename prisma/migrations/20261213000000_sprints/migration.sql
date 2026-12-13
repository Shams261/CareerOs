-- WI-169 (ADR-044): Start fresh and sprints. A sprint is the stretch between two Start fresh
-- presses; the owner may give it a length and may keep it when starting fresh.
--
-- Safe for the release before it, which runs against this database while the deploy rolls
-- out: two new nullable columns on "User" and a new table; nothing is dropped or renamed.

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "freshOn" DATE,
ADD COLUMN     "freshRequestId" TEXT,
ADD COLUMN     "sprintDays" INTEGER,
ADD COLUMN     "sprintStartedOn" DATE;

ALTER TABLE "User" ADD CONSTRAINT "user_sprint_days_range"
  CHECK ("sprintDays" IS NULL OR "sprintDays" BETWEEN 1 AND 365);

-- WI-169: the Silsila events Start fresh left to delete; each sync pass works through them.
ALTER TABLE "CalendarConnection" ADD COLUMN     "pendingEventDeletes" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- CreateTable
CREATE TABLE "Sprint" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "note" TEXT,
    "startedOn" DATE NOT NULL,
    "endedOn" DATE NOT NULL,
    "days" INTEGER NOT NULL,
    "report" JSONB NOT NULL,
    "data" JSONB NOT NULL,
    "requestId" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Sprint_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "sprint_name_length" CHECK (char_length("name") BETWEEN 1 AND 80),
    CONSTRAINT "sprint_note_length" CHECK ("note" IS NULL OR char_length("note") <= 280),
    CONSTRAINT "sprint_days_order" CHECK ("endedOn" >= "startedOn" AND "days" >= 1)
);

-- CreateIndex
CREATE INDEX "Sprint_userId_endedOn_idx" ON "Sprint"("userId", "endedOn");

-- CreateIndex
CREATE UNIQUE INDEX "Sprint_userId_requestId_key" ON "Sprint"("userId", "requestId");

-- AddForeignKey
ALTER TABLE "Sprint" ADD CONSTRAINT "Sprint_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
