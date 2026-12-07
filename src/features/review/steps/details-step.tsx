import Link from 'next/link';
import { confidenceWord } from '@/features/dsa/words';
import { hhmm, shortDate } from '@/lib/time';
import { formatMinutes } from '../domain';
import { plural } from '@/lib/copy';
import { kindName, shortWeekLabel, symbol, weekday } from '../labels';
import { Bar, Fact, Facts, KINDS, KINDS_ROW } from './parts';
import type { ReviewView } from '../page-data';
import { linkProps } from '@/components/ui/button-class';
import {
  CARD,
  JOB_FACTS,
  LEARNING_HISTORY,
  MUTED,
  PLAIN_LIST,
  STATUS_LINE,
  ui,
} from '@/components/ui/classes';
import { cn } from '@/lib/utils';
import { ALL_AREAS, type Areas } from '@/features/areas/domain';

// The week's days side by side, as many columns as fit.
const DAYS =
  'mx-0 my-2 grid grid-cols-[repeat(auto-fit,minmax(130px,1fr))] gap-x-4 gap-y-3 [overflow-wrap:anywhere]';

/** Details: every count, day by day, progress, what is still open, past reviews. */
export function DetailsStep({
  v,
  areas = ALL_AREAS,
}: {
  v: ReviewView;
  /** WI-153: an area that is off has no section and nothing still open here. */
  areas?: Areas;
}) {
  const { zone, w, s, next, trend, history, max } = v;
  const carry = {
    ...v.carry,
    dsa: areas.practice ? v.carry.dsa : [],
    jobs: areas.jobs ? v.carry.jobs : [],
  };
  return (
    <>
      <section className={CARD} aria-labelledby="execution-heading">
        <h2 id="execution-heading">Execution</h2>
        <dl className={JOB_FACTS}>
          <Fact label="Planned goals" value={s.totals.planned} />
          <Fact label="Done" value={s.totals.completed} />
          <Fact label="Skipped" value={s.totals.skipped} />
          <Fact label="Cancelled" value={s.totals.cancelled} />
          <Fact
            label="Not recorded"
            value={s.totals.unrecorded - s.totals.needsUpdate}
          />
          <Fact label="Recorded, needs update" value={s.totals.needsUpdate} />
        </dl>
        <h3 className="mt-4">Planned versus actual</h3>
        <Bar
          label="Focused work"
          planned={s.focus.planned}
          actual={s.focus.actual}
          max={max}
        />
        {s.rows.map((r) => (
          <Bar key={r.label} {...r} label={kindName(r.label)} max={max} />
        ))}
        <h3 className="mt-4">Day by day</h3>
        <div className={DAYS}>
          {s.days.map((d) => (
            <div key={d.day}>
              <strong>
                {weekday(d.day)}{' '}
                <span className={MUTED}>{shortDate(d.day)}</span>
              </strong>
              <ul className={PLAIN_LIST}>
                {d.items.map((i) => (
                  <li key={i.id}>
                    <span aria-hidden="true">{symbol[i.state][0]}</span>{' '}
                    {i.title}{' '}
                    <span className={MUTED}>{symbol[i.state][1]}</span>
                  </li>
                ))}
                {!d.items.length && <li className={MUTED}>No plan</li>}
              </ul>
            </div>
          ))}
        </div>
        {s.routines.length > 0 && (
          <>
            <h3 className="mt-4">By category</h3>
            <ul className={PLAIN_LIST}>
              {s.routines.slice(0, 8).map((r) => (
                <li key={r.label}>
                  {kindName(r.label)}: {r.completed} done · {r.planned} planned
                  {r.skipped ? ` · ${r.skipped} skipped` : ''}
                  {r.unrecorded ? ` · ${r.unrecorded} not recorded` : ''}
                </li>
              ))}
            </ul>
          </>
        )}
        {trend.length > 0 && (
          <>
            <h3 className="mt-4">Recent weeks</h3>
            <ul className={ui(PLAIN_LIST, KINDS, 'mt-2.5')}>
              {trend.map((t) => (
                <li key={t.monday} className={KINDS_ROW}>
                  {/* One date format on the page (WI-156, UX-11). */}
                  <span>{shortWeekLabel(t.monday)}</span>
                  <span className={MUTED}>
                    {formatMinutes(t.focus)} focus
                    {areas.jobs
                      ? ` · ${plural(t.applications, 'application')}`
                      : ''}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
        {w.goals.length > 0 && (
          <>
            <h3 className="mt-4">By goal</h3>
            <ul className={PLAIN_LIST}>
              {w.goals.map((g) => (
                <li key={g.goal}>
                  {g.goal}: planned {formatMinutes(g.planned)} · actual{' '}
                  {formatMinutes(g.actual)}
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section className={CARD} aria-labelledby="progress-heading">
        <h2 id="progress-heading">Progress</h2>
        {areas.practice && (
          <>
            <h3>
              Practice{w.dsa.topic ? ` · current topic ${w.dsa.topic}` : ''}
            </h3>
            <Facts
              items={[
                ['Attempts', w.dsa.attempts],
                ['Problems', w.dsa.uniqueProblems],
                ['New', w.dsa.newProblems],
                ['Revisions', w.dsa.revisionAttempts],
                ['Shaky to Okay', w.dsa.redToYellow],
                ['Okay to Solid', w.dsa.yellowToGreen],
                // Practice's rule for due (ADR-038), as of today (WI-156).
                ['Revisions due now', w.dsa.due],
              ]}
            />
            {w.dsa.attempts > 0 && (
              <p className={MUTED}>
                Practice now:{' '}
                {(['RED', 'YELLOW', 'GREEN'] as const)
                  .map(
                    (k) =>
                      `${w.dsa.current[k]} ${confidenceWord(k).toLowerCase()}`,
                  )
                  .join(' · ')}
              </p>
            )}
          </>
        )}
        <h3 className={areas.practice ? 'mt-4' : undefined}>
          Technical learning
          {w.learning.subject ? ` · focus ${w.learning.subject}` : ''}
        </h3>
        <Facts
          items={[
            ['Activities', w.learning.activities],
            ['Topics studied', w.learning.studied],
            ['Topics reviewed', w.learning.reviewed],
            ['Became interview ready', w.learning.becameReady],
            ['Back to needs review', w.learning.regressed],
          ]}
        />
        {areas.jobs && (
          <>
            <h3 className="mt-4">Job search</h3>
            <Facts
              items={[
                ['Applications submitted', w.jobs.submitted],
                ['Recruiter screens', w.jobs.recruiter],
                ['Assessments', w.jobs.assessment],
                ['Technical', w.jobs.technical],
                ['System design', w.jobs.systemDesign],
                ['Behavioral', w.jobs.behavioral],
                ['Final rounds', w.jobs.final],
                ['Interviews completed', w.jobs.completed],
                ['Follow-ups done', w.jobs.followUpsDone],
                ['Offers', w.jobs.offers],
                ['Rejections', w.jobs.rejections],
                ['Active now', w.jobs.active],
                ['Waiting on company', w.jobs.waiting],
                ['Action required', w.jobs.actionRequired],
              ]}
            />
          </>
        )}
        {areas.jobs && w.reflections.length > 0 && (
          <>
            <h3 className="mt-4">Interview notes this week</h3>
            {w.reflections.map((r) => (
              <article className={LEARNING_HISTORY} key={r.id}>
                <h4>
                  <Link
                    prefetch={false}
                    {...linkProps()}
                    href={`/jobs/${r.applicationId}#round-${r.id}`}
                  >
                    {r.company} — {r.title}
                  </Link>
                </h4>
                {r.toImprove && <p>Improve: “{r.toImprove}”</p>}
                {r.wentWell && (
                  <p className={MUTED}>Went well: “{r.wentWell}”</p>
                )}
                {r.topicsAsked && (
                  <p className={MUTED}>Topics: {r.topicsAsked}</p>
                )}
              </article>
            ))}
          </>
        )}
      </section>

      {(carry.dsa.length ||
        carry.learning.length ||
        carry.jobs.length ||
        s.unrecordedBlocks.length) > 0 && (
        <section className={CARD} aria-labelledby="carry-heading">
          <h2 id="carry-heading">Still open</h2>
          <ul className={PLAIN_LIST}>
            {carry.dsa.length > 0 && (
              <li>
                Revisions due now: {carry.dsa.length}{' '}
                {carry.dsa.slice(0, 3).map((p) => (
                  <Link
                    prefetch={false}
                    key={p.id}
                    {...linkProps('mr-2')}
                    href={`/dsa/${p.id}`}
                  >
                    {p.title}
                  </Link>
                ))}
              </li>
            )}
            {carry.learning.length > 0 && (
              <li>
                Technical reviews overdue: {carry.learning.length}{' '}
                {carry.learning.slice(0, 3).map((t) => (
                  <Link
                    prefetch={false}
                    key={t.id}
                    {...linkProps('mr-2')}
                    href={`/learn/topics/${t.id}`}
                  >
                    {t.title}
                  </Link>
                ))}
              </li>
            )}
            {carry.jobs.length > 0 && (
              <li>
                Job follow-ups overdue: {carry.jobs.length}{' '}
                {carry.jobs.slice(0, 3).map((a) => (
                  <Link
                    prefetch={false}
                    key={a.id}
                    {...linkProps('mr-2')}
                    href={`/jobs/${a.id}`}
                  >
                    {a.company}
                  </Link>
                ))}
              </li>
            )}
            {s.unrecordedBlocks.length > 0 && (
              <li>
                Goals not recorded this week: {s.unrecordedBlocks.length}{' '}
                {s.unrecordedBlocks.slice(0, 3).map((b) => (
                  <Link
                    prefetch={false}
                    key={b.id}
                    {...linkProps('mr-2')}
                    href={`/today?date=${b.day}`}
                  >
                    {b.title} ({weekday(b.day)})
                  </Link>
                ))}
              </li>
            )}
          </ul>
        </section>
      )}

      {next && (
        <section className={CARD} aria-labelledby="preview-heading">
          <h2 id="preview-heading">
            Next week&apos;s schedule{' '}
            <span className={MUTED}>
              · {next.generatedDays} of 7 days planned
            </span>
          </h2>
          {areas.practice && next.dsa.weak.length > 0 && (
            <p className={STATUS_LINE}>
              Shaky and okay problems:{' '}
              {next.dsa.weak
                .map(
                  (p) =>
                    `${p.title} (${confidenceWord(p.confidence).toLowerCase()})`,
                )
                .join(', ')}
            </p>
          )}
          {next.learning.needsReview.length > 0 && (
            <p className={STATUS_LINE}>
              Needs review:{' '}
              {next.learning.needsReview.map((t) => t.title).join(', ')}
            </p>
          )}
          <div className={DAYS}>
            {next.days.map((d) => (
              <div key={d.day}>
                <strong>
                  {weekday(d.day)}{' '}
                  <span className={MUTED}>
                    {d.generated ? 'planned' : 'from routines'}
                  </span>
                </strong>
                <ul className={PLAIN_LIST}>
                  {d.items.map((i, n) => (
                    <li key={n}>
                      {hhmm(i.start, zone)}–{hhmm(i.end, zone)} {i.title}
                    </li>
                  ))}
                  {!d.items.length && (
                    <li className={MUTED}>Nothing scheduled</li>
                  )}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className={CARD} aria-labelledby="history-heading">
        <h2 id="history-heading">Past reviews</h2>
        {history.length ? (
          <ul className={PLAIN_LIST}>
            {history.map((h) => {
              const m = h.weekStart.toISOString().slice(0, 10);
              return (
                <li key={m}>
                  {/* The review's own week, and that week's goals (WI-156, PM-4): the
                      same count Progress gives the week. */}
                  <Link
                    prefetch={false}
                    {...linkProps()}
                    href={`/review?week=${m}`}
                  >
                    {shortWeekLabel(m)}
                  </Link>{' '}
                  · {h.completedAt ? 'Completed' : 'Draft'} ·{' '}
                  {h.goals.total
                    ? `${h.goals.done} of ${plural(h.goals.total, 'goal')} done`
                    : 'no goals'}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className={MUTED}>No written reviews yet.</p>
        )}
        <p className={ui(STATUS_LINE, 'mt-4')}>
          <Link
            prefetch={false}
            {...linkProps()}
            href="/settings#notifications-heading"
          >
            Reminder preference in Settings
          </Link>
        </p>
      </section>
    </>
  );
}
