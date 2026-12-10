/**
 * WI-162, Part 4 (audits I, M and G): Rumi speaks the app's words. The vocabulary test in the
 * style of `BANNED_WORDS`: nothing the owner sees from `src/features/agent/` (cards, words,
 * messages, tool descriptions the model repeats, the prompt) says "block", "to plan",
 * "Open Today", "Grill" or "rung". Then the prompt's rules on dates, language, the streak and
 * cards, and the renderer's code, links and dates.
 */
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { systemPrompt } from '../src/features/agent/domain';
import { TOOLS, changesOf } from '../src/features/agent/registry';
import {
  READ_WORDS,
  REQUEST_WORDS,
  WRITE_WORDS,
  renderText,
  shownDates,
} from '../src/features/agent/text';
import {
  ASK_PLACEHOLDER,
  addGoalsLabel,
  addedGoals,
  goalsFor,
  openFor,
  pagesFor,
} from '../src/features/agent/words';
import { carriedStreak } from '../src/features/agent/plan-domain';
import { speakableLines } from '../src/features/agent/voice-domain';
import { QUIZ, questionOf, quizHeading } from '../src/lib/rumi';
import { rumiReads } from '../src/features/areas/domain';

/** The words the owner must never see from Rumi. */
const BANNED: [string, RegExp][] = [
  ['block', /\bblocks?\b/i],
  // The old button and page ("Add 2 blocks to plan", "in Plan"); "asks you to plan" is English.
  ['to plan', /\badd(s|ed|ing)?\b[^.]*\bto (the )?plan\b|\bin Plan\b/i],
  ['Open Today', /\bOpen Today\b/],
  ['Grill', /\bGrill\b/i],
  ['rung', /\brungs?\b/i],
];
/** Code identifiers keep their names: tool names, argument names and undo kinds. */
const withoutIdentifiers = (text: string) =>
  text
    .replace(/\b[a-z]+(?:_[a-z]+)+\b/g, ' ')
    .replace(/\b[a-z]+(?:-[a-z]+)+\b/g, ' ')
    .replace(/\b[a-z]+[A-Z]\w*\b/g, ' ');
/** The prompt's own sentence that forbids the words names them: it is the one exception. */
const ALLOWED = [
  /never "block", "add to plan", "Today" as a page's name or "Weekly review"\./,
  /On screen a planned block is a goal/,
];
function banned(text: string) {
  let t = withoutIdentifiers(text);
  for (const a of ALLOWED) t = t.replace(a, ' ');
  return BANNED.filter(([, re]) => re.test(t)).map(([w]) => w);
}

const AREAS = [
  { practice: true, jobs: true },
  { practice: false, jobs: true },
  { practice: true, jobs: false },
  { practice: false, jobs: false },
];
const base = {
  today: '2026-12-08',
  weekday: 'Tuesday',
  zone: 'America/Toronto',
  memory: [],
  planUntil: '2026-12-13',
  planAhead: '2026-12-14',
};

/**
 * What a source file shows the owner: JSX text, the labels of its controls and the messages it
 * returns or throws. Class names, imports and comments are code.
 */
function shown(source: string) {
  const code = source
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
  const out: string[] = [];
  const lit =
    String.raw`(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"|` +
    '`((?:[^`\\\\]|\\\\.)*)`)';
  const grab = (re: RegExp) => {
    for (const m of code.matchAll(re))
      out.push(
        m
          .slice(1)
          .filter((x) => x !== undefined)
          .join(' '),
      );
  };
  // JSX text between tags.
  grab(/>\s*([^<>{}=;]*[A-Za-z]{3,}[^<>{}=;]*)\s*</g);
  // The labels and messages.
  for (const key of [
    'label',
    'aria-label',
    'placeholder',
    'title',
    'detail',
    'message',
    'note',
    'eyebrow',
    'apply',
    'done',
    'final',
    'content',
  ])
    grab(new RegExp(`\\b${key}\\s*[=:]\\s*\\{?\\s*${lit}`, 'g'));
  grab(new RegExp(`new (?:Error|UserError)\\(\\s*${lit}`, 'g'));
  return out;
}

describe('Rumi speaks the app’s words (WI-162, audit I)', () => {
  it('says goal on the plan card, its receipt and its link', () => {
    expect(addGoalsLabel(1)).toBe('Add 1 goal');
    expect(addGoalsLabel(3)).toBe('Add 3 goals');
    expect(addGoalsLabel(3, true)).toBe('Prepare the week and add 3 goals');
    expect(goalsFor('2026-12-09')).toBe('Goals for Wed 9 Dec');
    expect(`${addedGoals(1)} · Wed 9 Dec`).toBe('Added 1 goal · Wed 9 Dec');
    expect(openFor('2026-12-08', '2026-12-08').label).toBe('Open Home');
    expect(openFor('2026-12-09', '2026-12-08')).toEqual({
      href: '/calendar?date=2026-12-09',
      label: 'Open Goal',
    });
    expect(ASK_PLACEHOLDER).toBe('Ask Rumi');
    expect(rumiReads({ practice: true, jobs: true })).toBe(
      'goals, study, practice and jobs',
    );
    expect(REQUEST_WORDS.delete_block.apply).toBe('Remove goal');
    expect(WRITE_WORDS.add_block).toBe('adding a goal');
  });

  it('calls Quiz me by one name', () => {
    expect(QUIZ).toBe('Quiz me');
    expect(quizHeading('Design a rate limiter')).toBe(
      'Quiz · Design a rate limiter',
    );
    expect(questionOf(1, 5)).toBe('Question 1 of 5');
  });

  it('never shows the old words in the words tables', () => {
    const words = [
      ...Object.values(READ_WORDS),
      ...Object.values(WRITE_WORDS),
      ...Object.values(REQUEST_WORDS).flatMap((w) => Object.values(w)),
      addGoalsLabel(1),
      addGoalsLabel(2, true),
      goalsFor('2026-12-09'),
      addedGoals(2),
      ASK_PLACEHOLDER,
      ...pagesFor({ practice: true, jobs: true }),
    ];
    for (const w of words) expect(banned(String(w)), String(w)).toEqual([]);
  });

  it('never tells the model the old words in a tool it may repeat', () => {
    for (const t of TOOLS) {
      const said = [
        t.function.description,
        ...(JSON.stringify(t.function.parameters).match(
          /"description":"[^"]*"/g,
        ) ?? []),
      ].join(' ');
      expect(banned(said), t.function.name).toEqual([]);
    }
  });

  it('never puts the old words in the prompt, for any areas', () => {
    for (const areas of AREAS) {
      const prompt = systemPrompt({ ...base, areas, streak: 'Day 3.' });
      expect(banned(prompt), JSON.stringify(areas)).toEqual([]);
      expect(prompt).not.toMatch(/Prepare with Rumi|Add to plan|Grill/);
      // The pages by the menu's names, only the areas that are on.
      expect(prompt).toContain(
        `The pages are ${pagesFor(areas).slice(0, -1).join(', ')} and Settings.`,
      );
      expect(prompt.includes('Practice')).toBe(areas.practice);
    }
  });

  it('never shows the old words on an agent screen or in its messages', () => {
    const dir = join(process.cwd(), 'src/features/agent');
    const files = [
      ...readdirSync(dir).map((f) => join(dir, f)),
      ...readdirSync(join(dir, 'handlers')).map((f) =>
        join(dir, 'handlers', f),
      ),
    ].filter((f) => /\.tsx?$/.test(f));
    const found: string[] = [];
    for (const f of files)
      for (const text of shown(readFileSync(f, 'utf8')))
        for (const w of banned(text))
          found.push(
            `${f.split('/agent/')[1]}: ${w} in "${text.slice(0, 80)}"`,
          );
    expect(found).toEqual([]);
  });

  it('derives the prompt’s list of changes from the registry, by area', () => {
    const all = systemPrompt({ ...base, areas: AREAS[0] });
    for (const c of [...changesOf('write'), ...changesOf('card')])
      expect(all).toContain(c);
    const none = systemPrompt({ ...base, areas: AREAS[3] });
    expect(none).not.toMatch(/change_stage|log_attempt|add_round/);
    expect(none).toContain('add_note (their words as a note on Home)');
  });

  it('names where Prepare is and never a button that is not there', () => {
    const jobs = systemPrompt({ ...base, areas: AREAS[0] });
    expect(jobs).toMatch(/Prepare, which sits inside the next interview/);
    expect(jobs).toMatch(/press Add interview on the application’s page/);
    expect(jobs).toMatch(/Set a next step/);
  });
});

describe('the prompt’s rules of tone (WI-162, audit M)', () => {
  const prompt = systemPrompt({ ...base, streak: 'Day 3.' });
  it('writes dates as the screen does and keeps tool arguments ISO', () => {
    // WI-162 (merge B's eval: "Dec 8, Dec 9"), on purpose: day first in a list too.
    expect(prompt).toMatch(/"Tue 17 Nov", day before month also in a list/);
    expect(prompt).toMatch(/never "Dec 8"/);
    expect(prompt).toMatch(/never "2026-11-17"/);
    expect(prompt).toMatch(/24 hours/);
    expect(prompt).toMatch(/Tool arguments stay YYYY-MM-DD/);
  });
  it('says tum in Hinglish, in the language of the last message, card or not', () => {
    expect(prompt).toMatch(/always say "tum"/);
    expect(prompt).toMatch(/never "aap"/);
    // Merge B's eval ("dabaogi"): no gendered verb for the owner.
    expect(prompt).toMatch(/Never a gendered verb for the owner/);
    expect(prompt).toMatch(
      /language of the owner’s last message.*also when your answer makes a card/,
    );
  });
  it('makes a card only when asked, and then says one sentence', () => {
    expect(prompt).toMatch(/Make a card only when the owner asks/);
    expect(prompt).toMatch(/its text is one sentence/);
  });
  it('says the streak once, only about the day or the plan', () => {
    expect(prompt).toMatch(/only once in a conversation/);
    expect(prompt).toMatch(/never after a note, a refusal/);
    // An answer that read the day or the plan carried it; a study answer did not.
    expect(carriedStreak(['get_today'])).toBe(true);
    expect(carriedStreak(['propose_blocks'])).toBe(true);
    expect(carriedStreak(['find_items'])).toBe(false);
    expect(carriedStreak([])).toBe(false);
    // Without the facts, no instruction to say them.
    expect(systemPrompt({ ...base, streak: null })).not.toMatch(
      /keeps a streak/,
    );
  });
  it('allows code and https links, still never HTML', () => {
    expect(prompt).toMatch(/between ``` fences with its indentation/);
    expect(prompt).toMatch(/https:\/\//);
    expect(prompt).toMatch(/No headings, tables, images or HTML/);
  });
});

describe('the renderer draws code, links and dates (WI-162, audit G)', () => {
  it('keeps a fenced block’s indentation, without the answer’s own', () => {
    const blocks = renderText(
      'Here:\n```python\n  def f(x):\n      return x * 2\n\n  print(f(2))\n```\nDone.',
    );
    expect(blocks).toEqual([
      { type: 'p', spans: [{ text: 'Here:', bold: false }] },
      { type: 'code', text: 'def f(x):\n    return x * 2\n\nprint(f(2))' },
      { type: 'p', spans: [{ text: 'Done.', bold: false }] },
    ]);
  });
  it('draws a fence still open (an answer on its way) to the end', () => {
    expect(renderText('```\nfor i in range(3):\n    pr')).toEqual([
      { type: 'code', text: 'for i in range(3):\n    pr' },
    ]);
  });
  it('makes inline code, and leaves a date inside code alone', () => {
    expect(renderText('Call `parse("2026-11-17")` on 2026-11-17.')[0]).toEqual({
      type: 'p',
      spans: [
        { text: 'Call ', bold: false },
        { text: 'parse("2026-11-17")', bold: false, code: true },
        { text: ' on Tue 17 Nov.', bold: false },
      ],
    });
    expect(renderText('```\nday = "2026-11-17"\n```')).toEqual([
      { type: 'code', text: 'day = "2026-11-17"' },
    ]);
  });
  it('shows an ISO day in prose as the screen does, and leaves a wrong one', () => {
    expect(shownDates('due since 2026-11-17, not 2026-02-30')).toBe(
      'due since Tue 17 Nov, not 2026-02-30',
    );
    expect(renderText('- **2026-12-09**: Graphs')[0]).toEqual({
      type: 'ul',
      items: [
        [
          { text: 'Wed 9 Dec', bold: true },
          { text: ': Graphs', bold: false },
        ],
      ],
    });
  });
  it('makes https links and Markdown links, nothing else', () => {
    expect(
      renderText(
        'Read https://example.com/a_b. Or [the docs](https://react.dev/learn).',
      )[0],
    ).toEqual({
      type: 'p',
      spans: [
        { text: 'Read ', bold: false },
        {
          text: 'https://example.com/a_b',
          bold: false,
          href: 'https://example.com/a_b',
        },
        { text: '. Or ', bold: false },
        { text: 'the docs', bold: false, href: 'https://react.dev/learn' },
        { text: '.', bold: false },
      ],
    });
  });
  it('keeps hostile strings as text, never a link or an element', () => {
    for (const hostile of [
      '<script>alert(1)</script>',
      '[click](javascript:alert(1))',
      'javascript:alert(1)',
      '[img](data:text/html;base64,PHNjcmlwdD4=)',
      'http://example.com',
      '<img src=x onerror=alert(1)>',
    ]) {
      const spans = renderText(hostile).flatMap((b) =>
        b.type === 'p' ? b.spans : [],
      );
      expect(
        spans.every((s) => !s.href),
        hostile,
      ).toBe(true);
      expect(spans.map((s) => s.text).join('')).toBe(hostile);
    }
  });
  it('never reads code aloud', () => {
    expect(speakableLines('Try this:\n```\nx = 1\n```\nThat is it.')).toEqual([
      'Try this:',
      'That is it.',
    ]);
  });
});
