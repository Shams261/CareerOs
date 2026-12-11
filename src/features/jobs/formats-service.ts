import 'server-only';
import { ownedApplication } from './owned';
import { locked, type ScheduleUser } from '@/server/lock';
import { formatsInput } from './formats';

/** Interview formats on an application and the owner's material for each (WI-047, WI-132). */
/** The formats this company's loop uses, as the owner ticked them (WI-047). */
export async function saveFormats(user: ScheduleUser, raw: unknown) {
  const { id, formats } = formatsInput.parse(raw);
  return locked(user.id, async (tx) => {
    const app = await ownedApplication(tx, user.id, id);
    return tx.jobApplication.update({
      where: { id: app.id },
      data: { formats: [...new Set(formats)] },
    });
  });
}
