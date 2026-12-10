/**
 * WI-162: Rumi's tool registry. The contract every tool must keep, and the exact tools array
 * the model is sent: a change to it shows in review as a snapshot change (the array is also the
 * start of the cached prefix, WI-143).
 */
import { describe, expect, it, vi } from 'vitest';
// The handler maps and Undo's kinds are server code; only their shape is read here.
vi.mock('server-only', () => ({}));
import { z } from 'zod';
import {
  TOOL_ARGS,
  TOOL_DEFS,
  TOOL_NAMES,
  TOOLS,
  refreshFor,
  toolClass,
  toolOn,
  unseenId,
} from '../src/features/agent/registry';
import {
  STORED_ONLY_KINDS,
  requestArgs,
} from '../src/features/agent/request-domain';
import {
  REQUEST_WORDS,
  READ_WORDS,
  WRITE_CARD_WORDS,
  WRITE_TOOLS,
  WRITE_WORDS,
} from '../src/features/agent/text';
import { CARDS, WRITES } from '../src/features/agent/handlers';
import { knowsUndo } from '../src/features/undo/service';
import { readToolCall, toolsFor } from '../src/features/agent/domain';

const of = (cls: string) =>
  TOOL_DEFS.filter((d) => d.cls === cls).map((d) => d.name as string);
const sorted = (xs: Iterable<string>) => [...xs].sort();
/** Every property path of a JSON schema, arrays as `[]`. */
function paths(node: Record<string, unknown>, at = ''): string[] {
  if (node.type === 'object')
    return Object.entries(
      (node.properties ?? {}) as Record<string, Record<string, unknown>>,
    ).flatMap(([k, v]) => {
      const p = at ? `${at}.${k}` : k;
      return [p, ...paths(v, p)];
    });
  if (node.type === 'array')
    return paths(node.items as Record<string, unknown>, `${at}[]`);
  return [];
}

describe('the tool registry (WI-162)', () => {
  it('holds each tool once, with words the model and the owner read', () => {
    expect(new Set(TOOL_NAMES).size).toBe(TOOL_NAMES.length);
    for (const d of TOOL_DEFS) {
      expect(d.describe.length, d.name).toBeGreaterThan(20);
      expect(toolClass(d.name)).toBe(d.cls);
    }
    // Reads are named under an answer ("Read: today"); cards and writes by their own words.
    for (const n of of('read')) expect(READ_WORDS[n], n).toBeTruthy();
    for (const n of of('write'))
      expect(WRITE_WORDS[n as keyof typeof WRITE_WORDS], n).toBeTruthy();
    for (const n of of('card')) {
      const w = REQUEST_WORDS[n];
      expect(w?.eyebrow && w.apply && w.done, n).toBeTruthy();
    }
  });

  it('has a handler for every card and write, and no kind falls through to another', () => {
    // WI-162 (Part 7), on purpose: two card kinds have no card tool. An application is added
    // at once now and shown as a card only for a likely duplicate; a held change (7.3) is made
    // by the loop. Both still need their words and handlers for stored answers.
    const kinds = [...of('card'), ...STORED_ONLY_KINDS];
    expect(sorted(kinds)).toEqual(sorted(Object.keys(requestArgs)));
    expect(sorted(Object.keys(CARDS))).toEqual(sorted(kinds));
    expect(sorted(Object.keys(REQUEST_WORDS))).toEqual(sorted(kinds));
    expect(sorted(WRITE_TOOLS)).toEqual(sorted(of('write')));
    expect(sorted(Object.keys(WRITES))).toEqual(sorted(of('write')));
    // 7.3: every change made at once can be held as a card, so each has card words.
    for (const n of of('write'))
      expect(
        WRITE_CARD_WORDS[n as keyof typeof WRITE_CARD_WORDS]?.apply,
        n,
      ).toBeTruthy();
    // Each card kind has its own handler object, never another kind's.
    const handlers = Object.values(CARDS);
    expect(new Set(handlers).size).toBe(handlers.length);
    // The card's arguments are the registry's, so what the model is told is what is parsed.
    for (const n of of('card'))
      expect(TOOL_ARGS[n as keyof typeof TOOL_ARGS]).toBe(
        requestArgs[n as keyof typeof requestArgs],
      );
  });

  it('gives every change an undo that Undo knows, or the reason it has none', () => {
    for (const d of TOOL_DEFS) {
      if (d.cls === 'read') {
        expect('undo' in d, d.name).toBe(false);
        continue;
      }
      const undo = (d as { undo?: { kind?: string; none?: string } }).undo;
      expect(undo, d.name).toBeTruthy();
      if (undo?.kind) expect(knowsUndo(undo.kind), undo.kind).toBe(true);
      else expect(undo?.none?.length, d.name).toBeGreaterThan(10);
      // WI-162 (3.2): a card without Undo says so on its receipt, and only such a card does.
      if (d.cls === 'card')
        expect(!!REQUEST_WORDS[d.name].final, d.name).toBe(!!undo?.none);
      expect(refreshFor([d.name]).length, d.name).toBeGreaterThan(0);
    }
  });

  it('checks every argument that names a record against the reads', () => {
    for (const d of TOOL_DEFS) {
      const props = Object.keys(d.args.shape);
      for (const key of d.idArgs) expect(props, d.name).toContain(key);
      // An argument that carries an id is always checked.
      for (const key of props.filter((k) => /Id$/.test(k)))
        expect(d.idArgs, `${d.name}.${key}`).toContain(key);
      for (const key of d.idArgs) {
        const seen = new Set(['seen-id']);
        expect(unseenId(d.name, { [key]: 'other' }, seen)).toBe(key);
        expect(unseenId(d.name, { [key]: 'seen-id' }, seen)).toBeNull();
      }
    }
  });

  it('derives a strict schema for the model, with a hint only where a property is', () => {
    for (const d of TOOL_DEFS) {
      // Strict Zod objects: anything else the model sends is refused, never guessed at.
      const json = z.toJSONSchema(d.args, { io: 'input' }) as Record<
        string,
        unknown
      >;
      expect(json.additionalProperties, d.name).toBe(false);
      const sent = TOOLS.find((t) => t.function.name === d.name)!;
      const all = paths(sent.function.parameters);
      for (const p of Object.keys((d as { hints?: object }).hints ?? {}))
        expect(all, d.name).toContain(p);
      const text = JSON.stringify(sent);
      for (const word of ['$schema', '"format"', '"pattern"', 'minLength'])
        expect(text, d.name).not.toContain(word);
    }
  });

  it('withholds an area’s tools while it is off, and refuses them by name', () => {
    for (const d of TOOL_DEFS) {
      const off = { practice: d.area !== 'practice', jobs: d.area !== 'jobs' };
      expect(toolOn(d.name, off), d.name).toBe(d.area === null);
      expect(
        toolsFor(off).some((t) => t.function.name === d.name),
        d.name,
      ).toBe(d.area === null);
    }
    const call = (name: string) => ({
      id: 'c',
      type: 'function' as const,
      function: { name, arguments: '{}' },
    });
    expect(
      readToolCall(call('get_jobs'), { practice: true, jobs: false }),
    ).toEqual({ ok: false, error: 'Unknown tool get_jobs' });
    // Retired in WI-162: no longer parsed, so a call to it changes nothing.
    expect(readToolCall(call('suggest_memory'))).toEqual({
      ok: false,
      error: 'Unknown tool suggest_memory',
    });
  });

  it('sends the model the same tools array, in its fixed order', () => {
    expect(TOOLS.map((t) => t.function.name)).toEqual(TOOL_NAMES);
    expect(JSON.stringify(TOOLS, null, 2)).toMatchSnapshot();
  });
});
