import 'server-only';
import { randomUUID } from 'node:crypto';
import type { ActionCard } from '../request-domain';

/** WI-118: a reopened card that adds a record runs again as a new request. */
export async function newRequestId(
  _tx: unknown,
  _user: unknown,
  c: ActionCard,
) {
  c.snapshot.requestId = randomUUID();
}
