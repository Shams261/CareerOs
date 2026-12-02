import { describe, expect, it } from 'vitest';
import {
  PSE_KEY,
  PSE_PROMPT_TEMPLATE,
  PSE_ROADMAP,
  PSE_SCENARIOS,
} from '../scripts/lib/pse-curriculum';
import { readBundle, validateBundle } from '../scripts/lib/roadmap-bundle';
import { renderPrompt } from '../src/features/roadmap/domain';
import { scopeLines } from '../src/features/roadmap/week-items-domain';

const items = PSE_ROADMAP.sections.flatMap((s) => s.items);
const bundle = {
  format: 'silsila-roadmap-bundle' as const,
  version: 1 as const,
  builtAt: '2026-12-02T00:00:00.000Z',
  roadmaps: [PSE_ROADMAP],
  dsa: { topics: [], problems: [] },
};

describe('the Practical Software Engineering roadmap (WI-148)', () => {
  it('has ten sections in order and forty items, pse-01 to pse-40', () => {
    expect(PSE_ROADMAP.key).toBe(PSE_KEY);
    expect(PSE_ROADMAP.sections.map((s) => s.name)).toEqual([
      '01 · Codebase Navigation & Developer Workflow',
      '02 · Practical Coding & Business Logic',
      '03 · Debugging & Bug Squash',
      '04 · Testing & Verification',
      '05 · Pull Requests & Code Review',
      '06 · Feature Implementation & API Integration',
      '07 · Production Bugs, Security & Reliability',
      '08 · Refactoring & Safe Changes',
      '09 · AI-Assisted Software Engineering',
      '10 · Interview Simulations',
    ]);
    expect(PSE_ROADMAP.sections.every((s) => s.items.length === 4)).toBe(true);
    expect(items.map((i) => i.slug)).toEqual(
      Array.from(
        { length: 40 },
        (_, n) => `pse-${String(n + 1).padStart(2, '0')}`,
      ),
    );
    // The title carries the same number as the slug.
    for (const i of items)
      expect(i.title.startsWith(`${i.slug.toUpperCase()} · `)).toBe(true);
    expect(items[11].title).toBe('PSE-12 · Unfamiliar repository bug squash');
    expect(items[19].title).toBe('PSE-20 · Write and defend a review');
    expect(items[37].title).toBe(
      'PSE-38 · API integration and pair programming',
    );
  });
  it('ranks sections 1 to 5 as P0, 6 to 8 as P1 and 9 to 10 as P2', () => {
    expect(items.map((i) => i.priority)).toEqual([
      ...Array(20).fill(1),
      ...Array(12).fill(2),
      ...Array(8).fill(3),
    ]);
  });
  it('makes every item usable: a time box, an exercise to generate and a Done when', () => {
    for (const i of items) {
      expect([45, 60, 90]).toContain(i.estimateMinutes);
      expect(i.checkpoint!.length).toBeGreaterThan(40);
      // The scope reads as bullets on the item: one line each.
      const lines = scopeLines(i.scope);
      for (const label of [
        'Scenario:',
        'Starter:',
        'Task:',
        'Deliver:',
        'Time box:',
        'Tool mode:',
        'Self-check:',
      ])
        expect(lines.filter((l) => l.startsWith(label))).toHaveLength(1);
      expect(i.scope).toContain(`Time box: ${i.estimateMinutes} minutes`);
      expect(i.scope).toMatch(
        /Tool mode: (Independent|Documentation allowed|AI-assisted)\n/,
      );
      // Nothing is kept on disk: an item carries no link to stored material and no notes.
      for (const r of i.references ?? [])
        expect(r.url).toMatch(/^https:\/\/[a-z0-9.-]+\//);
      expect(i.url).toBeUndefined();
      expect(i.notes).toBeUndefined();
    }
    // Warm-ups point at lessons that exist in Practice; they are named, never copied.
    expect(
      items.filter((i) => i.scope!.includes('Warm-up: Practice → Advanced'))
        .length,
    ).toBe(12);
    // The foundational items carry a second pass with an AI tool.
    expect(
      items.filter((i) => i.scope!.includes('Second pass:')).map((i) => i.slug),
    ).toEqual(['pse-05', 'pse-06', 'pse-10', 'pse-13']);
  });
  it('is a valid bundle on its own', () => {
    expect(validateBundle(bundle)).toEqual([]);
    expect(readBundle(JSON.parse(JSON.stringify(bundle))).ok).toBe(true);
    expect(
      validateBundle({
        ...bundle,
        roadmaps: [PSE_ROADMAP, { ...PSE_ROADMAP, title: 'Copy' }],
      }),
    ).toEqual([`Duplicate roadmap key: ${PSE_KEY}`]);
    expect(
      readBundle({
        ...bundle,
        roadmaps: [{ ...PSE_ROADMAP, key: 'Not A Key' }],
      }).ok,
    ).toBe(false);
  });
  it('fills the generator prompt for every stage with nothing left over', () => {
    expect(PSE_SCENARIOS.map((s) => s.id)).toEqual([
      'generate',
      'harder',
      'hint',
      'interviewer',
      'review',
      'debrief',
      'trend',
    ]);
    const item = items[11];
    for (const scenario of PSE_SCENARIOS) {
      const text = renderPrompt(
        PSE_PROMPT_TEMPLATE,
        { title: PSE_ROADMAP.title },
        { ...item, section: PSE_ROADMAP.sections[2].name },
        scenario,
        scenario.id === 'review' ? 'my diff' : '',
      );
      expect(text).not.toMatch(/\{\{/);
      expect(text).toContain('PSE-12 · Unfamiliar repository bug squash');
      expect(text).toContain('Time box: 90 minutes');
      expect(text).toContain(item.checkpoint!);
      expect(text).toContain(scenario.intro);
    }
    // The rules that keep a generated exercise runnable, unseen and honest.
    for (const rule of [
      'no dependencies',
      'node --test',
      'FACILITATOR.md only',
      'No real customer records',
      'If you could not run it, say so plainly',
      // Found by running the prompt's rules by hand (WI-148): a planted defect that the
      // shipped tests catch, and syntax Node cannot strip, are the two easy ways to break one.
      'the tests you ship pass',
      'git apply --check',
      'no enums',
      'with their .ts extension',
    ])
      expect(PSE_PROMPT_TEMPLATE).toContain(rule);
    // Only the debrief may reveal the answer; the hint and the interviewer never do.
    const intro = (id: string) => PSE_SCENARIOS.find((s) => s.id === id)!.intro;
    expect(intro('debrief')).toContain('may now reveal');
    expect(intro('hint')).toContain('Do not name the cause');
    expect(intro('interviewer')).toContain('Never give me the cause');
    expect(intro('trend')).toContain('Never invent a source');
  });
});
