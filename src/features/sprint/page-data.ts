import 'server-only';
import { notFound } from 'next/navigation';
import { db } from '@/server/db';
import { memo } from '@/server/memo';
import { dayKey } from '@/lib/time';
import type { ScheduleUser } from '@/server/lock';
import { stretchOf } from './service';
import { areasOf, type AreaFlags } from '@/features/areas/domain';
import {
  areaBubbles,
  defaultSprintName,
  reportBubbles,
  sprintStatus,
  type SprintReport,
} from './domain';

const label = (d: Date) => d.toISOString().slice(0, 10);

type StretchUser = ScheduleUser & {
  sprintStartedOn: Date | null;
  sprintDays: number | null;
  freshOn: Date | null;
};

/**
 * The stretch now, one read-only snapshot for Start fresh and Progress (ADR-017): every write
 * drops it, so neither shows an old one for longer than the memo's three minutes of reads.
 */
const stretchNow = (user: StretchUser, now: Date) =>
  memo(user.id, `stretch:${dayKey(now, user.timezone)}`, () =>
    stretchOf(user, now),
  );

/**
 * Progress's "This sprint so far" (WI-171, the owner's ask of 2026-12-13): the stretch since
 * the last Start fresh as its bubbles, live, with the day of its length when one is set.
 */
export async function sprintSoFar(user: StretchUser & AreaFlags, now: Date) {
  const report = await stretchNow(user, now);
  const startedOn = user.sprintStartedOn ? label(user.sprintStartedOn) : null;
  const status = sprintStatus(
    { startedOn, days: user.sprintDays },
    dayKey(now, user.timezone),
  );
  return {
    report,
    bubbles: areaBubbles(reportBubbles(report), areasOf(user)),
    // "day 3 of 7" only when the length counts this same stretch and has not run out: a length
    // chosen later counts from its own day, and one that ran out is Home's end card.
    status:
      status && !status.ended && startedOn === report.startedOn ? status : null,
  };
}

/** The kept sprints, newest first, for Progress and Settings. */
export async function sprintsFor(user: ScheduleUser) {
  const rows = await db().sprint.findMany({
    where: { userId: user.id },
    orderBy: { endedOn: 'desc' },
    select: {
      id: true,
      name: true,
      startedOn: true,
      endedOn: true,
      days: true,
      report: true,
    },
  });
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    startedOn: label(r.startedOn),
    endedOn: label(r.endedOn),
    days: r.days,
    report: r.report as unknown as SprintReport,
  }));
}

/** Start fresh's panel in Settings: the stretch now and the name it would be kept under. */
export async function startFreshView(
  user: ScheduleUser & {
    sprintStartedOn: Date | null;
    sprintDays: number | null;
    freshOn: Date | null;
  },
  now: Date,
) {
  const [stretch, kept] = await Promise.all([
    // A read-only snapshot (ADR-017): every write drops it, so Start fresh never shows an old one.
    stretchNow(user, now),
    db().sprint.count({ where: { userId: user.id } }),
  ]);
  return {
    stretch,
    kept,
    defaultName: defaultSprintName(kept, stretch),
    sprintDays: user.sprintDays,
    sprintStartedOn: user.sprintStartedOn ? label(user.sprintStartedOn) : null,
    today: dayKey(now, user.timezone),
  };
}

/** One kept sprint, the owner's only; anyone else's id is a 404. */
export async function sprintPage(user: ScheduleUser, id: string) {
  const row = await db().sprint.findFirst({
    where: { id, userId: user.id },
    select: {
      id: true,
      name: true,
      note: true,
      startedOn: true,
      endedOn: true,
      days: true,
      report: true,
      createdAt: true,
    },
  });
  if (!row) notFound();
  return {
    ...row,
    startedOn: label(row.startedOn),
    endedOn: label(row.endedOn),
    report: row.report as unknown as SprintReport,
  };
}

/** A kept sprint's stored export, for its Download data. */
export async function sprintData(user: ScheduleUser, id: string) {
  return db().sprint.findFirst({
    where: { id, userId: user.id },
    select: { name: true, endedOn: true, data: true },
  });
}
