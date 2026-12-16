import { RumiPose } from '@/features/agent/pose';
import { ArrowRight, Check } from 'lucide-react';
import { formatInTimeZone } from 'date-fns-tz';
import type { ReactNode } from 'react';
import type { ScheduleUser } from '@/server/lock';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { ZoneField } from '@/components/zone-field';
import { AddGoalForm } from '@/features/quicklog/goal-form';
import { GoalForm } from '@/features/roadmap/forms';
import { areasOf, type AreaFlags } from '@/features/areas/domain';
import { shortDate } from '@/lib/time';
import { zoneChoices } from '@/lib/zones';
import { firstScreenAction } from '@/features/account/actions';
import { dayPart } from './daily-line';
import { DailyLine } from './daily-line-card';
import { PanelButton, SidePanel } from './panels';
import { buttonProps } from '@/components/ui/button-class';
import { CHECK, EYEBROW, SETUP_CARD, ui } from '@/components/ui/classes';

/** A new workspace's zone (`ownerAccount`): until another is saved, the browser's is offered. */
const NEW_ZONE = 'America/Toronto';

/** A numbered step: its number, its heading and what it asks. */
function Step({
  n,
  title,
  optional = false,
  children,
}: {
  n: number;
  title: string;
  optional?: boolean;
  children: ReactNode;
}) {
  return (
    <li className="grid grid-cols-[28px_minmax(0,1fr)] gap-x-3 border-t border-divider py-5 first:border-t-0 first:pt-1 last:pb-0">
      <span
        className="inline-grid size-7 place-items-center rounded-pill bg-primary-soft text-[14px] font-semibold text-primary"
        aria-hidden="true"
      >
        {n}
      </span>
      <div className="min-w-0">
        <h3 className="m-0 mb-3 text-[17px]">
          {title}
          {optional && (
            <span className="font-normal text-meta"> (optional)</span>
          )}
        </h3>
        {children}
      </div>
    </li>
  );
}

/**
 * Home for a workspace that has never held a goal (WI-153; before it WI-065's three cards):
 * three short steps on one screen. 1 the timezone (filled from the browser) and whether
 * Practice and Jobs are on, saved by its own Save; 2 a Target, optional, in the Target form;
 * 3 the first goal, the screen's one primary action, which ends this screen.
 */
export function FirstRunToday({
  user,
  day,
  bounds,
  target,
  name = null,
}: {
  user: ScheduleUser & AreaFlags;
  day: string;
  bounds: { start: Date };
  /** The active Target, once there is one. */
  target: { title: string; targetDate: Date | null } | null;
  /** The owner's name, for the greeting (WI-073). */
  name?: string | null;
}) {
  const areas = areasOf(user);
  const part = dayPart(
    Number(formatInTimeZone(new Date(), user.timezone, 'H')),
  );
  const targetDay = target?.targetDate?.toISOString().slice(0, 10);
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
      <section
        className={ui(SETUP_CARD, 'max-w-[680px]')}
        aria-labelledby="welcome-heading"
      >
        <div className="mb-2 flex items-start justify-between gap-4">
          <div>
            <p className={ui(EYEBROW, 'text-primary')}>Welcome</p>
            <h2 id="welcome-heading" className="mt-1">
              Start small. Build your rhythm.
            </h2>
          </div>
          <RumiPose
            pose="checklist"
            size={88}
            className="flex-none phone:hidden"
            priority
          />
        </div>
        <ol className="m-0 list-none p-0">
          <Step n={1} title="Your timezone">
            <ActionForm
              action={firstScreenAction}
              label="Your timezone"
              className="grid gap-3"
            >
              <ZoneField
                zones={zoneChoices(user.timezone)}
                value={user.timezone}
                detect={user.timezone === NEW_ZONE}
              />
              <div className="grid gap-1">
                <label className={CHECK} data-ui="check">
                  <input
                    type="checkbox"
                    name="practiceOn"
                    defaultChecked={areas.practice}
                  />
                  I practise coding problems
                  <span className="text-meta">· Practice</span>
                </label>
                <label className={CHECK} data-ui="check">
                  <input
                    type="checkbox"
                    name="jobsOn"
                    defaultChecked={areas.jobs}
                  />
                  I&apos;m looking for a job
                  <span className="text-meta">· Jobs</span>
                </label>
              </div>
              <div>
                <Button variant="secondary">Save</Button>
              </div>
            </ActionForm>
          </Step>
          <Step n={2} title="Your long-term goal" optional>
            {target ? (
              <p className="m-0 flex items-center gap-2">
                <Check
                  size={16}
                  className="flex-none text-primary"
                  aria-hidden="true"
                />
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  <span className="sr-only">Done: </span>
                  {target.title}
                  {targetDay && (
                    <span className="text-meta"> · {shortDate(targetDay)}</span>
                  )}
                </span>
              </p>
            ) : (
              <PanelButton
                panel="first-goal"
                {...buttonProps({ variant: 'secondary', size: 'small' })}
              >
                Set a long-term goal
              </PanelButton>
            )}
          </Step>
          <Step n={3} title="Your first goal">
            <PanelButton
              panel="add-block"
              {...buttonProps({}, 'inline-flex items-center gap-1.5')}
            >
              Add my first goal <ArrowRight size={16} aria-hidden="true" />
            </PanelButton>
          </Step>
        </ol>
      </section>
      {/* A centred modal with its own scroll (WI-069), the same form as Today's. */}
      {/* The first goal needs only a title (WI-152): no time, no kind and no target. */}
      <SidePanel id="add-block" title="Add a goal" variant="modal">
        <AddGoalForm day={day} today={day} />
      </SidePanel>
      <SidePanel id="first-goal" title="Your long-term goal" variant="modal">
        <GoalForm compact horizon="long" />
      </SidePanel>
    </>
  );
}
