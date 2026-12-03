import { cookies } from 'next/headers';
import Link from 'next/link';
import { dayKey } from '@/lib/time';
import type { ScheduleUser } from '@/server/lock';
import { practiceNext } from '@/features/dsa/page-data';
import { PHASE_COOKIE } from '@/features/dsa/workspace';
import { StartTarget } from '@/features/quicklog/start-button';

/**
 * Today's "Now" (WI-150): the next thing in Practice with its own Start, so the day can begin
 * from Today without a block planned for it. Hidden while a session runs: the launcher above
 * already holds it.
 */
export async function NowNext({
  user,
  now,
}: {
  user: ScheduleUser;
  now: Date;
}) {
  const next = await practiceNext(
    user,
    dayKey(now, user.timezone),
    (await cookies()).get(PHASE_COOKIE)?.value,
  );
  if (!next) return null;
  return (
    <section
      className="card mb-4 flex flex-wrap items-center gap-x-4 gap-y-3 p-4"
      aria-labelledby="now-next-heading"
    >
      <div className="min-w-0 flex-1 basis-64">
        <p className="eyebrow m-0">
          Next in Practice · {next.pattern}
          {next.due > 0 && ` · ${next.due} due for revision`}
        </p>
        <h2 id="now-next-heading" className="m-0 mt-1 text-[1.1rem]">
          <Link
            href={next.href}
            prefetch={false}
            className="text-ink no-underline hover:underline"
          >
            {next.title}
          </Link>
        </h2>
      </div>
      <StartTarget target={`${next.kind}:${next.id}`} title={next.title} />
    </section>
  );
}
