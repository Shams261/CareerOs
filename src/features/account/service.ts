import 'server-only';
import { locked } from '@/server/lock';
import { UserError } from '@/lib/action-error';
import { isIanaZone } from '@/lib/zones';

/** A zone as the owner chose it, or a refusal in their words. */
function checkZone(value: unknown) {
  const zone = typeof value === 'string' ? value.trim() : '';
  if (!isIanaZone(zone))
    throw new UserError(
      'Timezone: choose a zone from the list, such as Asia/Kolkata.',
    );
  return zone;
}

/**
 * The owner's timezone (WI-153), from the first screen and Settings → Account. It sets every
 * local day, so it is written with the copy each reminder preference keeps, in one transaction
 * under the owner lock. The first screen also saves which areas are on (Practice, Jobs).
 * Planned goals are instants and stay where they are; generation reads the new zone from here on.
 */
export async function setTimezone(
  user: { id: string },
  value: unknown,
  areas?: { practiceOn: boolean; jobsOn: boolean },
) {
  const zone = checkZone(value);
  await locked(user.id, async (tx) => {
    await tx.user.update({
      where: { id: user.id },
      data: { timezone: zone, ...areas },
    });
    await tx.notificationPreference.updateMany({
      where: { userId: user.id },
      data: { timezone: zone },
    });
  });
  return zone;
}
