import { describe, expect, it } from 'vitest';
import {
  publishFeedback,
  subscribeFeedback,
} from '../src/components/feedback-channel';

describe('Today fixes (WI-066)', () => {
  it('shows the last result again to the outlet that mounts after the page changes', () => {
    const seen: string[] = [];
    const stop = subscribeFeedback('wi066', (f) =>
      seen.push(`a:${f.state.message}`),
    );
    publishFeedback('wi066', { ok: true, message: 'Deleted Graphs.' });
    stop();
    // The old outlet left with its layout; the new one gets the message, Undo with it.
    const stop2 = subscribeFeedback('wi066', (f) =>
      seen.push(`b:${f.state.message}`),
    );
    stop2();
    expect(seen).toEqual(['a:Deleted Graphs.', 'b:Deleted Graphs.']);
  });
});
