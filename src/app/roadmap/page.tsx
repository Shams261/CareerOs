import { inPractice } from '@/lib/item-href';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { owner } from '@/server/db';
import { dayKey } from '@/lib/time';
import { Disclosure } from '@/components/disclosure';
import { PageShortcuts } from '@/components/shortcuts';
import { UtilityMenu } from '@/components/utility-menu';
import { RoadmapIllustration } from '@/components/illustrations';
import { FeedbackOutlet } from '@/components/feedback-outlet';
import { PanelButton, SidePanel } from '@/components/side-panel';
import { BulkItemsForm, RoadmapForm } from '@/features/roadmap/forms';
import { RoadmapBands } from '@/features/roadmap/bands';
import {
  revisionDue,
  roadmapActivity,
  roadmapList,
} from '@/features/roadmap/service';
import { targets } from '@/features/goals/service';
import { continueTarget, revisionQueue } from '@/features/roadmap/domain';
import { roadmapRevisionRows } from '@/features/attention/domain';
import { AttentionPages } from '@/features/today/attention-rows';
import { buttonProps, linkProps } from '@/components/ui/button-class';
import {
  AGENDA_HEAD,
  AGENDA_HEADING,
  ATTENTION_EMPTY,
  EMPTY,
  MUTED,
  TODAY_HEAD,
  TODAY_HEAD_ACTIONS,
  TODAY_HEAD_ROW,
  TODAY_TITLE,
  TODAY_UTIL,
  ui,
} from '@/components/ui/classes';
import { cn } from '@/lib/utils';
export const metadata = { title: 'Roadmap' };

/**
 * The Roadmap page (WI-088): one line to the revision queue; the roadmaps as bands that open to
 * their weeks; one button to add your own roadmap. Since WI-152 the Target and this week's
 * goals are on Goal: this page is what there is to study.
 */
export default async function RoadmapPage({
  searchParams,
}: {
  /** `?open=<id>`: the band to open, as a week's back link asks (WI-158, UX-9). */
  searchParams: Promise<{ open?: string }>;
}) {
  const user = await owner(),
    now = new Date(),
    today = dayKey(now, user.timezone),
    { open } = await searchParams;
  // The Target names for the form come from the memoized Targets (WI-158, ARCH-5).
  const [{ goals }, every, allDue, activity] = await Promise.all([
    targets(user, now),
    roadmapList(user, now),
    revisionDue(user, now),
    roadmapActivity(user, now),
  ]);
  // WI-147: a roadmap presented in Practice is not listed here, and its revisions are due
  // there. Every other roadmap, the owner's own and the archived ones are untouched.
  const roadmaps = every.filter((r) => r.surface !== 'PRACTICE');
  const due = allDue.filter((i) => !inPractice(i));
  const live = roadmaps.filter((r) => !r.archivedAt),
    archived = roadmaps.filter((r) => r.archivedAt),
    dueRows = roadmapRevisionRows(due, now, user.timezone);
  const bands = live.map((r) => {
    const dueBySection = new Map<string, number>();
    for (const item of revisionQueue(r.items, today))
      dueBySection.set(item.section, (dueBySection.get(item.section) ?? 0) + 1);
    return {
      id: r.id,
      title: r.title,
      done: r.progress.done,
      total: r.progress.total,
      due: r.due,
      current: r.next?.section ?? null,
      nextTitle: r.next?.title ?? null,
      sections: r.sections.map((s) => ({
        ...s,
        due: dueBySection.get(s.name) ?? 0,
      })),
    };
  });
  return (
    <>
      <PageShortcuts
        shortcuts={[
          { key: 'n', label: 'Add your own roadmap', press: 'new-roadmap' },
        ]}
      />
      <header className={TODAY_HEAD} data-ui="today-head">
        <div className={TODAY_HEAD_ROW}>
          <div className={TODAY_TITLE}>
            <h1>Roadmap</h1>
          </div>
          <div className={TODAY_HEAD_ACTIONS}>
            <UtilityMenu label="Roadmap options">
              <Link
                {...buttonProps(
                  { variant: 'link', hook: 'today-util' },
                  TODAY_UTIL,
                )}
                href="/calendar"
                prefetch={false}
              >
                Target and this week
              </Link>
            </UtilityMenu>
          </div>
        </div>
      </header>
      <div className="mt-2 max-w-[1040px] min-[1600px]:mx-auto min-[1600px]:max-w-[1180px]">
        {/* The Target and this week's goals are on Goal since WI-152; here is what to study. */}
        {dueRows.length > 0 && (
          <p className="mx-0 mt-3.5 mb-1.5 flex flex-wrap gap-x-5 gap-y-1.5 text-[15px]">
            <PanelButton
              panel="revision"
              {...buttonProps({ variant: 'link' }, '[&_svg]:align-[-0.12em]')}
            >
              {dueRows.length} due for revision{' '}
              <ArrowRight size={14} aria-hidden="true" />
            </PanelButton>
          </p>
        )}
        <section aria-labelledby="roadmaps-heading" className="mt-[34px]">
          <div className={AGENDA_HEAD} data-ui="agenda-head">
            <h2 id="roadmaps-heading" className={AGENDA_HEADING}>
              Roadmaps{' '}
              {live.length > 0 && (
                <span
                  data-part="count"
                  className={ui(MUTED, 'text-[15px] font-medium')}
                >
                  · {live.length}
                </span>
              )}
            </h2>
          </div>
          <FeedbackOutlet channel="roadmaps" className="mb-2" />
          {!live.length && (
            <div className="grid max-w-(--reading-max) justify-items-start gap-1 px-0 pt-2 pb-3">
              <RoadmapIllustration className="mb-2.5 text-primary" />
              <h3 className="m-0">Your first roadmap</h3>
              <p className={ui(EMPTY, 'm-0')}>
                A roadmap is the list of topics and questions you want to be
                ready for, in weeks or sections, with what you have covered and
                what came up in interviews. Import your study material, or start
                one with Add your own roadmap.
              </p>
            </div>
          )}
          <RoadmapBands
            roadmaps={bands}
            // The roadmap in use: the one with the latest mark (WI-158, PM-4).
            defaultOpen={continueTarget(roadmaps, activity)?.roadmapId ?? null}
            open={open && live.some((r) => r.id === open) ? open : null}
          />
          {live.map((r) => (
            <SidePanel
              key={r.id}
              id={`add-items:${r.id}`}
              title={`Add items to ${r.title}`}
            >
              <BulkItemsForm
                roadmapId={r.id}
                sections={r.sections.map((s) => s.name)}
                section={r.next?.section ?? r.sections[0]?.name}
              />
            </SidePanel>
          ))}
          <div className="mt-[26px] flex justify-center [&_[data-ui~=disclosure-panel]]:mx-auto [&_[data-ui~=disclosure-panel]]:w-full [&_[data-ui~=disclosure-panel]]:max-w-[640px]">
            <Disclosure
              label="Add your own roadmap"
              variant={live.length ? 'secondary' : 'primary'}
              shortcut="new-roadmap"
              draft="roadmap:new"
            >
              <RoadmapForm
                goals={goals.map((g) => ({ id: g.id, title: g.title }))}
              />
            </Disclosure>
          </div>
          {archived.length > 0 && (
            <Disclosure
              variant="link"
              label={`Archived · ${archived.length}`}
              className="mt-4"
            >
              {archived.map((r) => (
                <p key={r.id}>
                  <Link
                    prefetch={false}
                    {...linkProps()}
                    href={`/roadmap/${r.id}`}
                  >
                    {r.title}
                  </Link>
                </p>
              ))}
            </Disclosure>
          )}
        </section>
        <SidePanel id="revision" title={`Due for revision · ${dueRows.length}`}>
          {dueRows.length ? (
            <AttentionPages items={dueRows} />
          ) : (
            <p className={ATTENTION_EMPTY}>Nothing due for revision.</p>
          )}
        </SidePanel>
      </div>
    </>
  );
}
