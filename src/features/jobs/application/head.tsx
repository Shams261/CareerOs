import Link from 'next/link';
import { ArrowLeft, ExternalLink } from 'lucide-react';
import { shortDate } from '@/lib/time';
import { FeedbackOutlet } from '@/components/feedback-outlet';
import { PanelButton } from '@/components/side-panel';
import { BAR_TITLE } from '@/components/bar-title';
import { calendarDate, label } from '@/features/jobs/domain';
import { ZoneOptions } from '@/features/jobs/forms';
import { StageMenu } from '@/features/jobs/stage-menu';
import { MoreMenu } from '@/components/more-menu';
import type { ApplicationView } from '../page-data';
import { buttonProps, linkProps } from '@/components/ui/button-class';
import { MENU_ITEM, MENU_ITEM_DANGER } from '@/components/ui/classes';

/**
 * The application's head (WI-161): the company in the header's band with the posting and one ⋯,
 * the role and where under it, then the stage as one control.
 */
export function ApplicationHead({ v }: { v: ApplicationView }) {
  const { app } = v;
  // Where and when, quieter than the role (the owner's review: the role reads first).
  const facts = [
    app.location,
    app.workArrangement !== 'UNKNOWN' ? label(app.workArrangement) : null,
    app.appliedAt
      ? `Applied ${shortDate(calendarDate(app.appliedAt))}${app.source ? ` via ${app.source}` : ''}`
      : null,
  ].filter(Boolean);
  return (
    <>
      <ZoneOptions />
      <header className={BAR_TITLE}>
        <Link
          {...linkProps('inline-flex items-center gap-1 phone:min-h-11')}
          href="/jobs"
          prefetch={false}
          aria-label="Back to Jobs"
        >
          <ArrowLeft size={16} aria-hidden="true" />
        </Link>
        <h1 className="m-0 font-display text-[32px] leading-none font-semibold tracking-[-0.01em] [overflow-wrap:anywhere] phone:text-[28px]">
          {app.company}
        </h1>
        <div className="flex items-center gap-2">
          {app.jobUrl && (
            <a
              {...buttonProps({ variant: 'secondary', size: 'small' })}
              href={app.jobUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              <ExternalLink size={15} aria-hidden="true" /> Job posting
            </a>
          )}
          <MoreMenu label={`More for ${app.company}`}>
            <PanelButton panel="details" className={MENU_ITEM}>
              Edit application
            </PanelButton>
            <PanelButton
              panel="details"
              focus="delete"
              className={MENU_ITEM_DANGER}
            >
              Delete application
            </PanelButton>
          </MoreMenu>
        </div>
      </header>
      <p className="m-0 text-[18px] font-semibold text-ink [overflow-wrap:anywhere]">
        {app.role}
      </p>
      {facts.length > 0 && (
        <p className="mx-0 mt-0.5 mb-3 text-[14px] text-meta [overflow-wrap:anywhere]">
          {facts.join(' · ')}
        </p>
      )}
      {/* Keyed by the stage, so a result that moves the application redraws it. */}
      <StageMenu key={app.stage} id={app.id} stage={app.stage} />
      <FeedbackOutlet channel="stage" className="mt-2" />
      <FeedbackOutlet channel="answer" className="mt-2" />
    </>
  );
}
