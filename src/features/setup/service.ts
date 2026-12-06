import 'server-only';
import { db } from '@/server/db';
import { memo } from '@/server/memo';
import { isTestNamed } from '@/lib/test-data';
import type { ScheduleUser } from '@/server/lock';
import { areasOf, type AreaFlags } from '@/features/areas/domain';
import { setupSteps } from './domain';

/** The facts behind Make Silsila yours (WI-050): five small reads, memoized like snapshots. */
async function loadSetup(user: ScheduleUser, jobs: boolean) {
  const [goal, routines, calendar, devices, apps] = await Promise.all([
    db().goal.count({
      where: { userId: user.id, status: 'ACTIVE', targetDate: { not: null } },
    }),
    db().routineBlock.count({ where: { userId: user.id, enabled: true } }),
    db().calendarConnection.findUnique({
      where: { userId: user.id },
      select: { status: true },
    }),
    db().pushSubscription.count({
      where: { userId: user.id, revokedAt: null },
    }),
    jobs
      ? db().jobApplication.findMany({
          where: { userId: user.id },
          select: { company: true, role: true },
          take: 20,
        })
      : [],
  ]);
  return setupSteps({
    goalDate: goal > 0,
    routines,
    calendar: calendar?.status ?? null,
    devices,
    applications: apps.filter((a) => !isTestNamed(a.company, a.role)).length,
    jobs,
  });
}
/** WI-153: with Jobs off there is no application step (and no read for it). */
export const setupState = (user: ScheduleUser & AreaFlags) => {
  const jobs = areasOf(user).jobs;
  return memo(user.id, `setup:${jobs}`, () => loadSetup(user, jobs));
};
