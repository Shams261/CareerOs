import { RumiPose } from '@/features/agent/pose';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { areaGate } from '@/features/areas/gate';
import { aiConfig } from '@/lib/env';
import { AGENT_NAME } from '@/features/agent/constants';
import { agentSetting } from '@/features/agent/memory-service';
import { readVoiceLang } from '@/features/agent/voice-domain';
import { mockFor } from '@/features/prep/mock';
import { MockInterview } from '@/features/prep/mock-ui';
import { linkProps } from '@/components/ui/button-class';
import {
  EYEBROW,
  PAGE_HEAD_BUTTONS,
  PAGE_HEAD_POSE,
  TODAY_SUMMARY,
  ui,
} from '@/components/ui/classes';
import { cn } from '@/lib/utils';

export const metadata = { title: 'Mock interview' };

/** A mock interview from a prep doc (WI-108): the doc's questions, Rumi's feedback. */
export default async function MockPage({
  params,
}: {
  params: Promise<{ id: string; docId: string }>;
}) {
  // Jobs off (WI-154): decided before any loader, so nothing is read or sent.
  const gate = await areaGate('jobs');
  if (gate.off) return gate.off;
  const user = gate.user;
  const { id, docId } = await params;
  const [mock, setting] = await Promise.all([
    mockFor(user, docId),
    agentSetting(user),
  ]);
  if (!mock || mock.applicationId !== id || !aiConfig()) notFound();
  return (
    <>
      <Link
        {...linkProps()}
        href={`/jobs/${id}/prep/${docId}`}
        prefetch={false}
      >
        <ArrowLeft size={14} aria-hidden="true" /> {mock.company} prep doc
      </Link>
      <p className={ui(EYEBROW, 'mt-4')}>With {AGENT_NAME}</p>
      <div
        className={ui(PAGE_HEAD_POSE, PAGE_HEAD_BUTTONS)}
        data-ui="page-head"
      >
        <RumiPose pose="mock-interview" size={64} className="mr-[-4px]" />
        <h1>Mock interview · {mock.company}</h1>
      </div>
      <p className={TODAY_SUMMARY} data-ui="today-summary">
        {mock.questions.length} questions from the prep doc · one paragraph of
        feedback each · no scores
      </p>
      {mock.questions.length ? (
        <MockInterview
          docId={docId}
          questions={mock.questions}
          voice={{
            consented: !!setting.voiceConsentAt,
            lang: readVoiceLang(setting.voiceLang),
            speakReplies: setting.speakReplies,
          }}
        />
      ) : (
        <p>This doc has no questions to practise from.</p>
      )}
    </>
  );
}
