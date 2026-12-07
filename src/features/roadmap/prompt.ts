/**
 * The study prompt (ADR-033): the roadmap's template filled with one item and a scenario, built
 * on the client and never stored. Kept free of Zod (WI-159), so the item rows that copy it from
 * their ⋯ bundle no schema.
 */
/** A prompt scenario: the owner picks one when copying a study prompt. */
export type Scenario = { id: string; name: string; intro: string };
/** A curated starting point shown read-only with an item. */
export type Reference = { label: string; url: string; kind?: string };

const PRIORITY_LABEL = { 1: 'P0', 2: 'P1', 3: 'P2' } as const;

/** Offered when a roadmap has no scenarios of its own. */
export const DEFAULT_SCENARIOS: Scenario[] = [
  {
    id: 'start',
    name: 'Start or continue',
    intro:
      'Teach this topic directly, intuition first, then the mechanism, trade-offs and failure modes. No diagnostic questions or compulsory quiz. Pause for my doubts; when I say continue, move on.',
  },
  {
    id: 'doubt',
    name: 'Explain my doubt differently',
    intro:
      'I am stuck on one part of this topic. Use the doubt below if given, otherwise ask what is unclear. Reteach it from first principles with a new example or dry run. Do not quiz me.',
  },
  {
    id: 'research',
    name: 'Research deeper',
    intro:
      'Go deeper on this topic and its gaps. Prefer official documentation and reliable engineering sources; treat community posts as opinion. Say so when browsing is unavailable; never invent sources.',
  },
  {
    id: 'questions',
    name: 'Interview questions',
    intro:
      'Give the highest-value SDE II interview questions for exactly this scope, with concise model answers, likely follow-ups and common traps, in one organized batch. Do not quiz me interactively.',
  },
  {
    id: 'summary',
    name: 'Revision summary',
    intro:
      'Summarize only what we actually covered: mental model, mechanism, key insights, misconceptions, open questions and a short revision sheet. Mark it studied, not verified.',
  },
  {
    id: 'pause',
    name: 'Pause and checkpoint',
    intro:
      'I am stopping now. Summarize what we covered, my unresolved doubts and the exact next step, then write a compact RESUME CONTEXT block I can paste into a new chat. Do not mark anything complete.',
  },
];

/**
 * The default study prompt. Placeholders: `{{topic}} {{section}} {{roadmap}} {{scope}}
 * {{checkpoint}} {{priority}} {{estimate}} {{references}} {{notes}} {{scenario}} {{extra}}`.
 */
export const DEFAULT_PROMPT_TEMPLATE = `STUDY SESSION — {{roadmap}}
Section: {{section}}
Topic: {{topic}}
Priority: {{priority}}
Scope to cover: {{scope}}
Done means: {{checkpoint}}

Reference starting points (verify; do not pretend to have read what you cannot open):
{{references}}

My notes so far:
{{notes}}

Teach in simple Hinglish with standard English technical terms, intuition before depth, aimed at an engineer with about four years of experience preparing for SDE II interviews. Do not ask diagnostic questions or force quizzes. Distinguish studied from verified.

WHAT I WANT NOW:
{{scenario}}
{{extra}}
Begin now.`;

export type PromptItem = {
  title: string;
  section: string;
  scope?: string | null;
  checkpoint?: string | null;
  priority?: number;
  estimateMinutes?: number | null;
  references?: Reference[] | null;
  notes?: string | null;
  url?: string | null;
};
/**
 * Fills a roadmap's template with one item and the chosen scenario. Pure; unknown
 * placeholders stay in the text so a typo is visible rather than silently dropped.
 */
export function renderPrompt(
  template: string | null | undefined,
  roadmap: { title: string },
  item: PromptItem,
  scenario: Scenario,
  extra = '',
) {
  const refs = [
    ...(item.references ?? []).map(
      (r) => `- ${r.label}: ${r.url}${r.kind ? ` (${r.kind})` : ''}`,
    ),
    ...(item.url ? [`- Link: ${item.url}`] : []),
  ];
  const values: Record<string, string> = {
    topic: item.title,
    section: item.section,
    roadmap: roadmap.title,
    scope: item.scope?.trim() || 'Not written down; use the topic title.',
    checkpoint:
      item.checkpoint?.trim() || 'I can explain it and apply it without notes.',
    priority: PRIORITY_LABEL[(item.priority ?? 2) as 1 | 2 | 3],
    estimate: item.estimateMinutes
      ? `${item.estimateMinutes} minutes`
      : 'not set',
    references: refs.length ? refs.join('\n') : '- none listed',
    notes: item.notes?.trim() || '- none yet',
    scenario: scenario.intro,
    extra: extra.trim()
      ? `\nADDITIONAL CONTEXT / DOUBT / LINK:\n${extra.trim()}\n`
      : '',
  };
  return (template?.trim() || DEFAULT_PROMPT_TEMPLATE)
    .replace(/\{\{\s*([a-z]+)\s*\}\}/g, (m, key: string) => values[key] ?? m)
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * The prompt an item's ⋯ copies first, and its three follow-ups (WI-159, the owner's decision
 * 3): the roadmap's own scenarios, chosen by id. An exercise roadmap (one with a "hint" stage)
 * offers Hint, Review my work and Debrief; a concept roadmap Explain my doubt, Active recall and
 * Interview questions, found by id or, failing that, by name; then the next scenarios in the
 * roadmap's order until there are three. The first copy is "generate" or "start" when the
 * roadmap has one, else its first scenario. The full list stays in Edit roadmap → Advanced.
 */
export function promptChoices(scenarios: Scenario[]): {
  main: Scenario | null;
  followUps: Scenario[];
} {
  const main =
    scenarios.find((s) => s.id === 'generate') ??
    scenarios.find((s) => s.id === 'start') ??
    scenarios[0] ??
    null;
  const rest = scenarios.filter((s) => s !== main);
  const byId = (id: string) => rest.find((s) => s.id === id);
  const exercise = ['hint', 'review', 'debrief'].map(byId);
  if (exercise.every(Boolean))
    return { main, followUps: exercise as Scenario[] };
  const picked: Scenario[] = [];
  const take = (s: Scenario | undefined) => {
    if (s && !picked.includes(s)) picked.push(s);
  };
  const concept: [string[], RegExp][] = [
    [['doubt', 'explain'], /doubt|explain/i],
    [['recall', 'active-recall', 'quiz'], /recall|quiz|test me/i],
    [['questions', 'interview'], /interview|question/i],
  ];
  for (const [ids, name] of concept)
    take(
      ids.map(byId).find(Boolean) ??
        rest.find((s) => !picked.includes(s) && name.test(s.name)),
    );
  for (const s of rest) if (picked.length < 3) take(s);
  return { main, followUps: picked.slice(0, 3) };
}

/** References as the item form edits them: `Label | https://url`, one per line. */
export const referenceLines = (refs: Reference[] | null | undefined) =>
  (refs ?? [])
    .map((r) => [r.label, r.url, r.kind].filter(Boolean).join(' | '))
    .join('\n');
