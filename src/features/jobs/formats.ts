import { z } from 'zod';
import { aiPolicies, interviewTypes } from './domain';

/**
 * Interview formats (WI-047). A company's loop is a few of these; each points at the owner's
 * own imported roadmap material, by roadmap title, section and import slug, so practising a
 * format means opening the next item there. Pure: the service loads the items.
 */
export const practiceFormats = [
  'CODING',
  'AI_ASSISTED',
  'CODE_REVIEW',
  'DEBUGGING',
  'PRACTICAL',
  'SYSTEM_DESIGN',
  'BEHAVIORAL',
  'ASSESSMENT',
] as const;
export type Format = (typeof practiceFormats)[number];
export const isFormat = (t: string): t is Format =>
  (practiceFormats as readonly string[]).includes(t);

/**
 * Every round type in the owner's words. The older ones read as `label` always made them (a
 * round's default title); the generic `label` would say "Ai assisted".
 */
export const typeLabel: Record<(typeof interviewTypes)[number], string> = {
  RECRUITER: 'Recruiter',
  ASSESSMENT: 'Assessment',
  CODING: 'Coding',
  SYSTEM_DESIGN: 'System design',
  BEHAVIORAL: 'Behavioral',
  HIRING_MANAGER: 'Hiring manager',
  FINAL: 'Final',
  OTHER: 'Other',
  AI_ASSISTED: 'AI-assisted coding',
  CODE_REVIEW: 'Code review',
  DEBUGGING: 'Bug squash / debugging',
  PRACTICAL: 'Practical / integration',
};
export const typeText = (t: string) =>
  typeLabel[t as keyof typeof typeLabel] ?? t;

export type AiPolicy = (typeof aiPolicies)[number];
export const aiPolicyLabel: Record<AiPolicy, string> = {
  UNKNOWN: 'Not known',
  ALLOWED: 'AI allowed',
  NOT_ALLOWED: 'AI not allowed',
};

export const formatsInput = z.object({
  id: z.string().min(1),
  formats: z.array(z.enum(practiceFormats)).max(practiceFormats.length),
});
