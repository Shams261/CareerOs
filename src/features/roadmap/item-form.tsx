'use client';
import { useEffect, useState } from 'react';
import { ActionForm } from '@/components/action-form';
import type { RoadmapItem } from '@/generated/prisma/client';
import { referenceLines, type Reference } from './prompt';
import { itemAction } from './actions';
import type { LinkOption } from './forms';
import { Button } from '@/components/ui/button';
import { DSA_FORM, FORM_GRID, MUTED } from '@/components/ui/classes';

/**
 * The links the form offers, read when it opens (WI-158, ARCH-6): a week page no longer reads
 * and sends a few hundred options for a form that is rarely opened. Null while they load; the
 * item's own link stays chosen meanwhile, so a save before they arrive keeps it.
 */
function useLinkOptions() {
  const [links, setLinks] = useState<LinkOption[] | null>(null);
  useEffect(() => {
    let live = true;
    fetch('/api/roadmap/links', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : { links: [] }))
      .then((body: { links?: LinkOption[] }) => {
        if (live) setLinks(body.links ?? []);
      })
      .catch(() => {
        if (live) setLinks([]);
      });
    return () => {
      live = false;
    };
  }, []);
  return links;
}

/**
 * The per-item edit form is a client component so a closed form costs the page only its
 * props: with a few hundred items, rendering every form on the server (each with the full
 * link picker) made the roadmap page tens of megabytes. It mounts only when its panel opens.
 */

/** What the form edits: the item's own fields (a full row fits, and so does a row view's). */
export type ItemFormItem = Pick<
  RoadmapItem,
  | 'id'
  | 'roadmapId'
  | 'title'
  | 'section'
  | 'kind'
  | 'priority'
  | 'estimateMinutes'
  | 'url'
  | 'askedNote'
  | 'scope'
  | 'checkpoint'
  | 'references'
  | 'notes'
  | 'sourceRef'
  | 'learningTopicId'
  | 'dsaTopicId'
  | 'dsaProblemId'
>;

export function ItemForm({
  item,
  sections,
  onPending,
  onSettled,
}: {
  item: ItemFormItem;
  sections: string[];
  /** Passed through to the form, so the page can follow an item moved to another week (WI-089). */
  onPending?: (form: FormData) => void;
  onSettled?: (result: { ok?: boolean }) => void;
}) {
  const links = useLinkOptions();
  const current = item.learningTopicId
    ? `learning:${item.learningTopicId}`
    : item.dsaTopicId
      ? `dsa-topic:${item.dsaTopicId}`
      : item.dsaProblemId
        ? `problem:${item.dsaProblemId}`
        : '';
  return (
    <ActionForm
      action={itemAction}
      label={`Edit ${item.title}`}
      className={DSA_FORM}
      onPending={onPending}
      onSettled={onSettled}
    >
      <input type="hidden" name="id" value={item.id} />
      <div className={FORM_GRID} data-ui="form-grid">
        <label>
          Title
          <input
            name="title"
            required
            maxLength={200}
            defaultValue={item.title}
          />
        </label>
        {/* A roadmap's groups are its parts on screen (WI-159, U); the field keeps its name. */}
        <label>
          Part
          <input
            name="section"
            required
            maxLength={120}
            list={`sections-edit-${item.roadmapId}`}
            defaultValue={item.section}
          />
        </label>
        <label>
          Kind
          <select name="kind" defaultValue={item.kind}>
            <option value="CONCEPT">Concept</option>
            <option value="QUESTION">Question</option>
          </select>
        </label>
        <label>
          Linked to
          {/* Remounted once the options arrive, so the item's link is chosen among them. */}
          <select
            key={links ? 'links' : 'loading'}
            name="link"
            defaultValue={current}
            aria-busy={!links}
          >
            <option value="">Nothing</option>
            {!links && current && (
              <option value={current}>Its current link</option>
            )}
            {links?.map((l) => (
              <option key={l.value} value={l.value}>
                {l.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Priority
          <select name="priority" defaultValue={item.priority}>
            <option value={1}>First</option>
            <option value={2}>Important</option>
            <option value={3}>Later</option>
          </select>
        </label>
        <label>
          Estimate (minutes)
          <input
            name="estimateMinutes"
            type="number"
            min={1}
            max={6000}
            defaultValue={item.estimateMinutes ?? ''}
          />
        </label>
        <label>
          Link (optional)
          <input name="url" type="url" defaultValue={item.url ?? ''} />
        </label>
        <label>
          Where it came up (optional)
          <input
            name="askedNote"
            maxLength={200}
            defaultValue={item.askedNote ?? ''}
            placeholder="Amazon phone screen"
          />
        </label>
      </div>
      <datalist id={`sections-edit-${item.roadmapId}`}>
        {sections.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
      <label>
        Scope: what to cover
        <textarea
          name="scope"
          rows={3}
          maxLength={8000}
          defaultValue={item.scope ?? ''}
        />
      </label>
      <label>
        Checkpoint: what done means
        <textarea
          name="checkpoint"
          rows={2}
          maxLength={4000}
          defaultValue={item.checkpoint ?? ''}
        />
      </label>
      <label>
        References, one per line as <code>Label | https://url</code>
        <textarea
          name="references"
          rows={3}
          maxLength={20000}
          defaultValue={referenceLines(
            (item.references as Reference[] | null) ?? [],
          )}
        />
      </label>
      <label>
        Notes for revision (links are fine)
        <textarea
          name="notes"
          rows={6}
          maxLength={20000}
          defaultValue={item.notes ?? ''}
        />
      </label>
      {item.sourceRef && (
        <p className={MUTED}>Imported from: {item.sourceRef}</p>
      )}
      <Button>Save item</Button>
    </ActionForm>
  );
}
