/**
 * WI-162 (Part 9.3, D14, D18): Rumi's numbers checked against what it read. From an answer that
 * read the records, every clock time, every date and every number of two or more digits or
 * with a unit must be in the facts (this answer's reads, the prompt's fact lines, the owner's
 * own words, this answer's cards and changes), compared by value, or be the sum or difference
 * of two numbers in them, a list's length in them, or a time in them moved by a number of
 * minutes in them. Pure; covered by tests/rumi-grounding.test.ts.
 *
 * It ships measuring only: `GROUNDING.mode` is `measure` (the tokens are stored on the answer,
 * nothing is shown, nothing is called). `enforce` asks once more and, if still ungrounded,
 * shows "Not from your records: …". The owner switches it when the eval shows it rarely fires
 * on a good answer.
 */
export type GroundingMode = 'off' | 'measure' | 'enforce';
/** Mutable only so tests can switch it; the release ships `measure`. */
export const GROUNDING: { mode: GroundingMode } = { mode: 'measure' };

const MONTHS = [
  'jan',
  'feb',
  'mar',
  'apr',
  'may',
  'jun',
  'jul',
  'aug',
  'sep',
  'oct',
  'nov',
  'dec',
];
type Token = { text: string; kind: 'time' | 'date' | 'number'; value: number };

/** Prose only: code blocks and inline code are not claims about the records. */
const prose = (text: string) =>
  text.replace(/```[\s\S]*?```/g, ' ').replace(/`[^`]*`/g, ' ');

/** The times, dates and numbers in a text, by value. */
function tokensOf(text: string, all = false): Token[] {
  const t = prose(text);
  const out: Token[] = [];
  const taken: [number, number][] = [];
  const free = (i: number, n: number) =>
    !taken.some(([a, b]) => i < b && i + n > a);
  const push = (m: RegExpExecArray, tok: Omit<Token, 'text'>) => {
    taken.push([m.index, m.index + m[0].length]);
    out.push({ text: m[0], ...tok });
  };
  // ISO days first, then "Tue 17 Nov" / "17 Nov", then clock times.
  for (const m of t.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g))
    push(m as RegExpExecArray, {
      kind: 'date',
      value: Number(m[2]) * 100 + Number(m[3]),
    });
  for (const m of t.matchAll(
    /\b(?:(?:mon|tue|wed|thu|fri|sat|sun)\w*,? )?(\d{1,2}) (jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\w*\b/gi,
  ))
    if (free(m.index!, m[0].length))
      push(m as RegExpExecArray, {
        kind: 'date',
        value: (MONTHS.indexOf(m[2].toLowerCase()) + 1) * 100 + Number(m[1]),
      });
  for (const m of t.matchAll(/\b([01]?\d|2[0-3]):([0-5]\d)\b/g))
    if (free(m.index!, m[0].length))
      push(m as RegExpExecArray, {
        kind: 'time',
        value: Number(m[1]) * 60 + Number(m[2]),
      });
  // "1h 30m", then numbers: with a unit, or of two digits or more (or every number, for facts).
  for (const m of t.matchAll(
    /\b(\d+)\s*h(?:ours?)?\s*(\d+)\s*m(?:in(?:utes?)?)?\b/gi,
  ))
    if (free(m.index!, m[0].length))
      push(m as RegExpExecArray, {
        kind: 'number',
        value: Number(m[1]) * 60 + Number(m[2]),
      });
  for (const m of t.matchAll(
    /\b(\d+(?:\.\d+)?)(\s*(%|min(?:ute)?s?\b|h(?:ours?)?\b|days?\b|goals?\b|problems?\b|items?\b|points?\b|of \d+))?/gi,
  )) {
    if (!free(m.index!, m[0].length)) continue;
    const value = Number(m[1]);
    const unit = (m[3] ?? '').toLowerCase();
    if (!all && !unit && m[1].replace('.', '').length < 2) continue;
    push(m as RegExpExecArray, { kind: 'number', value });
    // An hour count also stands for its minutes ("2 hours" = 120 min).
    if (/^h/.test(unit))
      out.push({ text: m[0], kind: 'number', value: value * 60 });
  }
  return out;
}

/**
 * The tokens of `answer` that the facts do not ground. `lists` are the lengths of the lists in
 * the reads (a count Rumi made of a list it read is grounded).
 */
export function ungrounded(
  answer: string,
  facts: readonly string[],
  lists: readonly number[] = [],
) {
  const known = facts.flatMap((f) => tokensOf(f, true));
  const numbers = new Set([
    ...known.filter((k) => k.kind === 'number').map((k) => k.value),
    ...lists,
  ]);
  const times = new Set(
    known.filter((k) => k.kind === 'time').map((k) => k.value),
  );
  const dates = new Set(
    known.filter((k) => k.kind === 'date').map((k) => k.value),
  );
  const nums = [...numbers].slice(0, 300);
  const derived = (v: number) =>
    nums.some((a) => nums.some((b) => a + b === v || Math.abs(a - b) === v));
  const seen = new Set<string>();
  const missing: string[] = [];
  const answerTokens = tokensOf(answer);
  for (const tok of answerTokens) {
    // An hour count is grounded when either its hours or its minutes are.
    const twins = answerTokens.filter(
      (t) => t.text === tok.text && t.kind === tok.kind,
    );
    const ok = twins.some((t) =>
      t.kind === 'date'
        ? dates.has(t.value)
        : t.kind === 'time'
          ? times.has(t.value) ||
            [...times].some((x) =>
              nums.some((n) => x + n === t.value || x - n === t.value),
            )
          : numbers.has(t.value) || derived(t.value),
    );
    if (!ok && !seen.has(tok.text)) {
      seen.add(tok.text);
      missing.push(tok.text);
    }
  }
  return missing;
}

/** The lengths of every list in a read's JSON, for counts Rumi makes of them. */
export function listLengths(value: unknown, into: number[] = []): number[] {
  if (Array.isArray(value)) {
    into.push(value.length);
    for (const v of value) listLengths(v, into);
  } else if (value && typeof value === 'object')
    for (const v of Object.values(value)) listLengths(v, into);
  return into;
}

/** The note for the one more round `enforce` asks for. */
export const groundingNote = (missing: readonly string[]) =>
  `[Silsila: these are not in the records you read: ${missing.join(', ')}. Rewrite the answer using only what the records say, or say you cannot see it.]`;
/** The line under an answer still ungrounded after that round (shown only in `enforce`). */
export const notFromRecords = (missing: readonly string[]) =>
  `Not from your records: ${missing.join(', ')}.`;
