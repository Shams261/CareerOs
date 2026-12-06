import { RumiPose } from '@/features/agent/pose';
import Link from 'next/link';
import { cookies } from 'next/headers';
import { ArrowRight, CalendarClock, Check, Circle, Plus } from 'lucide-react';
import { FeedbackOutlet } from '@/components/feedback-outlet';
import { formatInTimeZone } from 'date-fns-tz';
import type { ScheduleUser } from '@/server/lock';
import { RoutineForm } from '@/features/schedule/forms';
import { AddGoalForm } from '@/features/quicklog/goal-form';
import { ROUTINE_TEMPLATES } from '@/features/schedule/templates';
import { GoalForm } from '@/features/roadmap/forms';
import { hideFirstStepsAction } from './actions';
import { FIRST_STEPS_COOKIE } from './first-steps-cookie';
import { firstSteps } from './home';
import { dayPart } from './daily-line';
import { DailyLine } from './daily-line-card';
import { PanelButton, SidePanel } from './panels';
import { hasLearningFocus } from './reads';
import { cn } from '@/lib/utils';
import { buttonProps } from '@/components/ui/button-class';
import {
  AGENDA_HEAD,
  AGENDA_HEADING,
  CARD,
  EYEBROW,
  MUTED,
  PLAIN_LIST,
  pillClass,
  ui,
} from '@/components/ui/classes';

/**
 * Today for an empty account (WI-065, ADR-027): one welcoming action, three optional steps
 * and a calm empty day. Nothing is required: Add my first goal opens the goal form (WI-152)
 * and the steps (goal, study times, a learning focus) open in panels. The 20-minute pick under
 * it left with the For today picks (WI-092).
 */
export async function FirstRunToday({
  user,
  day,
  bounds,
  goals,
  name = null,
}: {
  user: ScheduleUser;
  day: string;
  bounds: { start: Date };
  goals: { id: string; title: string; status: string }[];
  /** The owner's name, for the greeting (WI-073). */
  name?: string | null;
}) {
  const [hidden, focus] = await Promise.all([
    cookies().then((c) => !!c.get(FIRST_STEPS_COOKIE)),
    // A learning focus: any roadmap item or practice problem the owner has begun.
    hasLearningFocus(user),
  ]);
  const { steps, done } = firstSteps({
    hasGoal: goals.some((g) => g.status === 'ACTIVE'),
    hasRoutine: false,
    hasFocus: focus,
  });
  const part = dayPart(
    Number(formatInTimeZone(new Date(), user.timezone, 'H')),
  );
  return (
    <>
      {/* The daily line greets here too (WI-073): the first-run header is Today's header. */}
      <header
        className="mb-5 data-[band=on]:[&>[data-ui~=eyebrow]]:hidden"
        data-band-host
      >
        <p className={EYEBROW} data-ui="eyebrow">
          {formatInTimeZone(bounds.start, user.timezone, 'EEEE · d MMMM yyyy')}
        </p>
        <h1 className="m-0 mt-1">Today</h1>
        <DailyLine
          day={day}
          part={part}
          name={name}
          zone={user.timezone}
          dateLabel={formatInTimeZone(
            bounds.start,
            user.timezone,
            'EEEE · d MMMM',
          )}
        />
      </header>
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(260px,340px)] items-start gap-6 max-[900px]:grid-cols-[minmax(0,1fr)]">
        <div className="grid min-w-0 gap-5">
          <section
            className="relative rounded-[16px] border border-border bg-primary-soft py-7 pr-[164px] pl-[30px] phone:py-[22px] phone:pr-[112px] phone:pl-5"
            aria-labelledby="welcome-heading"
          >
            <RumiPose
              pose="checklist"
              size={128}
              className="absolute right-[22px] bottom-3.5 phone:right-3 phone:!w-[92px] phone:[--pose:92px]"
              priority
            />
            <p className={ui(EYEBROW, 'text-primary')}>A good place to start</p>
            <h2
              id="welcome-heading"
              className="mt-2 mb-2 text-[clamp(24px,2.6vw,30px)] tracking-[-0.02em]"
            >
              Start small. Build your rhythm.
            </h2>
            <p className="m-0 mb-5 max-w-[52ch] text-ink-2">
              Choose one thing that matters today. Silsila turns it into a clear
              next step, without filling your day for you.
            </p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-3 [&_[data-ui~=button]_svg]:align-[-0.15em]">
              <PanelButton panel="add-block" {...buttonProps({})}>
                Add my first goal <ArrowRight size={16} aria-hidden="true" />
              </PanelButton>
            </div>
          </section>
          <section
            className={ui(CARD, 'first-day')}
            aria-labelledby="agenda-heading"
          >
            <div className={AGENDA_HEAD} data-ui="agenda-head">
              <div>
                <h2 id="agenda-heading" className={AGENDA_HEADING}>
                  Your day
                </h2>
                <p className={ui(MUTED, 'm-0 mt-0.5 text-[14px]')}>
                  A simple plan, only when you are ready
                </p>
              </div>
              <PanelButton
                panel="add-block"
                {...buttonProps(
                  { variant: 'link' },
                  'inline-flex items-center gap-1 text-[17px] whitespace-nowrap',
                )}
                data-part="add"
                data-shortcut="add-block"
              >
                <Plus size={16} aria-hidden="true" /> Add a goal
              </PanelButton>
            </div>
            <FeedbackOutlet channel="blocks" className="mb-3" />
            <div className="flex items-start gap-3.5 rounded-md border border-dashed border-border p-[18px]">
              <span
                className="inline-grid size-9 flex-none place-items-center rounded-[50%] bg-primary-soft text-primary"
                aria-hidden="true"
              >
                <CalendarClock size={20} />
              </span>
              <div>
                <p className="m-0 mb-0.5 font-semibold">
                  Nothing scheduled yet
                </p>
                <p className={ui(MUTED, 'm-0')}>
                  Add one goal, or leave today open. Your next step shows here
                  when you are ready.
                </p>
              </div>
            </div>
          </section>
          <p className="m-0 text-[14px] text-meta">
            One next step, at your pace.
          </p>
        </div>
        {!hidden && (
          <section
            className={ui(CARD, 'first-steps')}
            aria-labelledby="first-steps-heading"
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 id="first-steps-heading" className="m-0 text-[18px]">
                Your first 3 steps
              </h2>
              <span className={pillClass()}>{done} of 3</span>
            </div>
            <ol className={PLAIN_LIST}>
              {steps.map((s) => (
                <li
                  key={s.key}
                  className="grid grid-cols-[20px_minmax(0,1fr)_auto] items-center gap-2.5 border-t border-t-divider px-0 py-3"
                >
                  <span
                    className={s.done ? 'text-primary' : 'text-meta'}
                    aria-hidden="true"
                  >
                    {s.done ? <Check size={16} /> : <Circle size={16} />}
                  </span>
                  <span className="grid gap-0.5 text-[14px]">
                    <span
                      className={cn(
                        'text-[15px] font-semibold',
                        s.done && 'text-meta',
                      )}
                    >
                      <span className="sr-only">
                        {s.done ? 'Done: ' : 'To do: '}
                      </span>
                      {s.title}
                    </span>
                    <span className={MUTED}>{s.hint}</span>
                  </span>
                  {!s.done &&
                    (s.key === 'focus' ? (
                      <Link
                        {...buttonProps({
                          variant: 'secondary',
                          size: 'small',
                        })}
                        href="/roadmap"
                        prefetch={false}
                        aria-label={`Pick: ${s.title}`}
                      >
                        Pick
                      </Link>
                    ) : (
                      <PanelButton
                        panel={s.key === 'goal' ? 'first-goal' : 'first-times'}
                        {...buttonProps({
                          variant: 'secondary',
                          size: 'small',
                        })}
                        aria-label={`${s.key === 'goal' ? 'Set' : 'Add'}: ${s.title}`}
                      >
                        {s.key === 'goal' ? 'Set' : 'Add'}
                      </PanelButton>
                    ))}
                </li>
              ))}
            </ol>
            <form action={hideFirstStepsAction}>
              <button
                type="submit"
                {...buttonProps({ variant: 'link' }, 'mt-2.5')}
              >
                Skip for now
              </button>
            </form>
          </section>
        )}
      </div>
      {/* A centred modal with its own scroll (WI-069), the same form as Today's. */}
      {/* The first goal needs only a title (WI-152): no time, no kind and no target. */}
      <SidePanel id="add-block" title="Add a goal" variant="modal">
        <AddGoalForm day={day} today={day} room />
      </SidePanel>
      <SidePanel id="first-goal" title="Choose your target" variant="modal">
        <GoalForm compact />
      </SidePanel>
      <SidePanel id="first-times" title="Set your study times" variant="modal">
        <RoutineForm goals={goals} compact templates={[...ROUTINE_TEMPLATES]} />
      </SidePanel>
    </>
  );
}
