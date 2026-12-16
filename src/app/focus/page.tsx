import { redirect } from 'next/navigation';
import { owner } from '@/server/db';
import { clockTime, dayKey } from '@/lib/time';
import { FocusView } from '@/features/execution/focus';
import { categoryGroup } from '@/lib/categories';
import { recordedBefore } from '@/features/execution/focus-domain';
import { focusBlock, runningSession } from '@/features/execution/page-data';
import { blockTargets } from '@/features/schedule/page-data';
import { addressId, resourceUrl } from '@/lib/validation';
export const metadata = { title: 'Focus' };

/**
 * The Focus session (WI-027). `?block=` opens Focus for that block (Begin starts it); without
 * it Focus shows the running session. At most two statements: the running session and a block.
 */
export default async function FocusPage({
  searchParams,
}: {
  searchParams: Promise<{ block?: string; minutes?: string }>;
}) {
  const user = await owner(),
    now = new Date(),
    query = await searchParams,
    // WI-166: an address value that cannot be an id (a NUL byte, say) is no block.
    asked = addressId(query.block);
  const running = await runningSession(user);
  // A session is already running for something else: Focus shows that one (one at a time).
  if (running && asked && asked !== running.taskId) redirect('/focus');
  const blockId = running ? running.taskId : (asked ?? null);
  const block = blockId ? await focusBlock(user, blockId) : null;
  if (!running && !block) redirect('/today');
  // "Start 20 min" from a study nudge (WI-028): a short target instead of the planned end.
  const minutes = Number(query.minutes);
  const target =
    Number.isInteger(minutes) && minutes >= 5 && minutes <= 180
      ? minutes
      : null;
  // WI-149: after Complete, a block that was for a problem asks "How did it go?" there, and
  // one for a lesson opens the lesson; any other block returns to Home as before.
  const goal = block
    ? (await blockTargets(user, [block]))[block.id]
    : undefined;
  // Since WI-155 a Practice lesson asks too ("Done with this lesson?"), so it gets the block;
  // since WI-159 a roadmap item does the same on its part's page, before its `#item-`.
  const after = goal
    ? block!.dsaProblemId || goal.href.startsWith('/dsa/learn/')
      ? `${goal.href}?block=${block!.id}`
      : block!.roadmapItemId && goal.href.startsWith('/roadmap/')
        ? goal.href.replace(/(#|$)/, `&block=${block!.id}$1`)
        : goal.href
    : undefined;
  // The problem or lesson one press away (WI-155, PM-4): its page, and where it is solved.
  const problem =
    block?.dsaProblem && block.dsaProblem.userId === user.id
      ? block.dsaProblem
      : null;
  const goalLinks = goal
    ? {
        page: { href: goal.href, label: goal.label },
        out:
          problem && resourceUrl.safeParse(problem.problemUrl).success
            ? {
                href: problem.problemUrl,
                label: `Open on ${problem.platform.trim() || 'the web'}`,
              }
            : null,
      }
    : null;
  const session = running
    ? {
        id: running.id,
        startedAt: running.startedAt.toISOString(),
        notes: running.notes,
        since: clockTime(running.startedAt, user.timezone),
      }
    : null;
  return (
    <FocusView
      title={block?.title ?? categoryGroup(running!.category)}
      block={
        block && {
          id: block.id,
          title: block.title,
          category: block.category,
          plannedStart: block.plannedStart.toISOString(),
          plannedEnd: block.plannedEnd.toISOString(),
          window: `${clockTime(block.plannedStart, user.timezone)}–${clockTime(block.plannedEnd, user.timezone)}`,
          minutes: target,
          doneBefore: recordedBefore(block.sessions),
          interview: !!block.interviewRoundId,
          canStart:
            ['PLANNED', 'IN_PROGRESS'].includes(block.status) &&
            block.dailyPlan.date.toISOString().slice(0, 10) ===
              dayKey(now, user.timezone),
        }
      }
      session={session}
      after={after}
      target={goalLinks}
      renderedAt={now.toISOString()}
    />
  );
}
