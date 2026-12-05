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
  goalsOverview,
  revisionDue,
  roadmapList,
} from '@/features/roadmap/service';
import { continueTarget, revisionQueue } from '@/features/roadmap/domain';
import { roadmapRevisionRows } from '@/features/attention/domain';
import { AttentionPages } from '@/features/today/attention-rows';
export const metadata = { title: 'Roadmap' };

/**
 * The Roadmap page (WI-088): one line to the revision queue; the roadmaps as bands that open to
 * their weeks; one button to add your own roadmap. Since WI-152 the Target and this week's
 * goals are on Goal: this page is what there is to study.
 */
export default async function RoadmapPage() {
  const user = await owner(),
    now = new Date(),
    today = dayKey(now, user.timezone);
  const [goals, every, allDue] = await Promise.all([
    goalsOverview(user, now),
    roadmapList(user, now),
    revisionDue(user, now),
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
      <header className="today-head">
        <div className="today-head-row">
          <div className="today-title">
            <h1>Roadmap</h1>
          </div>
          <div className="today-head-actions">
            <UtilityMenu>
              <Link
                className="link-button today-util"
                href="/calendar"
                prefetch={false}
              >
                Target and this week
              </Link>
            </UtilityMenu>
          </div>
        </div>
      </header>
      <div className="roadmap-single">
        {/* The Target and this week's goals are on Goal since WI-152; here is what to study. */}
        {dueRows.length > 0 && (
          <p className="more-line">
            <PanelButton panel="revision" className="link-button">
              {dueRows.length} due for revision{' '}
              <ArrowRight size={14} aria-hidden="true" />
            </PanelButton>
          </p>
        )}
        <section aria-labelledby="roadmaps-heading">
          <div className="agenda-head">
            <h2 id="roadmaps-heading" className="agenda-heading">
              Roadmaps{' '}
              {live.length > 0 && (
                <span
                  data-part="count"
                  className="muted text-[15px] font-medium"
                >
                  · {live.length}
                </span>
              )}
            </h2>
          </div>
          <FeedbackOutlet channel="roadmaps" className="mb-2" />
          {!live.length && (
            <div className="empty-state">
              <RoadmapIllustration className="setup-illustration" />
              <h3>Your first roadmap</h3>
              <p className="empty">
                A roadmap is the list of topics and questions you want to be
                ready for, in weeks or sections, with what you have covered and
                what came up in interviews. Import your study material, or start
                one with Add your own roadmap.
              </p>
            </div>
          )}
          <RoadmapBands
            roadmaps={bands}
            defaultOpen={continueTarget(roadmaps)?.roadmapId ?? null}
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
          <div className="roadmap-add">
            <Disclosure
              label="Add your own roadmap"
              variant={live.length ? 'secondary' : 'primary'}
              shortcut="new-roadmap"
              draft="roadmap:new"
            >
              <RoadmapForm goals={goals} />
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
                    className="link"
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
            <p className="attention-empty">Nothing due for revision.</p>
          )}
        </SidePanel>
      </div>
    </>
  );
}
