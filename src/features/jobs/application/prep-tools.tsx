import Link from 'next/link';
import { dayKey, shortDate } from '@/lib/time';
import { PanelButton, SidePanel } from '@/components/side-panel';
import { AGENT_NAME } from '@/features/agent/constants';
import { PreparePanel } from '@/features/prep/panel';
import type { ApplicationView } from '../page-data';
import { buttonProps, linkProps } from '@/components/ui/button-class';
import { PLAIN_LIST, ui } from '@/components/ui/classes';
import { cn } from '@/lib/utils';

/** The prep docs and Prepare with Rumi (WI-042), inside the next round or in the rail. */
export function PrepTools({ v }: { v: ApplicationView }) {
  const { app, zone, docs, prepPreview } = v;
  return (
    <>
      {docs.length > 0 && (
        <ul className={ui(PLAIN_LIST, 'mx-0 mt-0 mb-3 grid gap-1')}>
          {docs.map((d) => (
            <li key={d.id}>
              <Link
                {...linkProps()}
                href={`/jobs/${app.id}/prep/${d.id}`}
                prefetch={false}
              >
                Prep doc · {shortDate(dayKey(d.createdAt, zone))}
              </Link>
            </li>
          ))}
        </ul>
      )}
      <PanelButton
        panel="prep-rumi"
        {...buttonProps({ variant: 'secondary', size: 'small' })}
      >
        {docs.length ? 'Prepare again' : `Prepare with ${AGENT_NAME}`}
      </PanelButton>
      <SidePanel id="prep-rumi" title={`Prepare with ${AGENT_NAME}`}>
        <PreparePanel
          applicationId={app.id}
          company={app.company}
          preview={prepPreview}
        />
      </SidePanel>
    </>
  );
}
