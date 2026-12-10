import 'server-only';
/**
 * "Remember that…" (WI-162, decision D8): a "Rumi knows" line at once (`addMemoryIn`), visible
 * and removable in Settings; Undo removes it. Refused while memory is off in Settings.
 */
import { AGENT_NAME } from '@/features/agent/constants';
import { addMemoryIn } from '../memory-service';
import { WRITE_UNDO, rememberArgs } from '../write-domain';
import { action, refused, type WriteHandler } from './write';

export const remember: WriteHandler = {
  async run({ tx, user, now }, args) {
    const a = rememberArgs.parse(args);
    const setting = await tx.agentSetting.findUnique({
      where: { userId: user.id },
      select: { memoryEnabled: true },
    });
    if (setting && !setting.memoryEnabled)
      return refused(
        `"${AGENT_NAME} knows" is off. The owner can turn it on in Settings → Rumi.`,
      );
    const row = await addMemoryIn(tx, user, a.text, 'PREFERENCE', now);
    return {
      result: { done: true, kept: a.text },
      action: action('remember', `${AGENT_NAME} knows`, row.text, {
        kind: WRITE_UNDO.remember,
        payload: { id: row.id },
      }),
    };
  },
};
