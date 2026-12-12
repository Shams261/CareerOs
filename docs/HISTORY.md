# History

On 2026-11-02 (WI-120) the repository dropped documents that described finished work or screens that have since been redrawn. Nothing was lost: the whole tree before the cleanup is kept under the git tag **`docs-archive-2026-11-02`**.

- Browse it: <https://github.com/Shams261/CareerOs/tree/docs-archive-2026-11-02/docs>
- Read one file locally: `git show docs-archive-2026-11-02:docs/WI-010-HANDOFF.md`

## What moved to the tag

| Path                                                                                                                                                                                       | What it was                                                                                                                                                                 |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/WI-002-HANDOFF.md` … `docs/WI-110-HANDOFF.md`, `docs/WI-005.1-HANDOFF.md`, `docs/WI-008.1-HANDOFF.md` … `docs/WI-008.3-HANDOFF.md`, `docs/R5-HANDOFF.md`, `docs/V2-R1-R3-HANDOFF.md` | Per-work-item handoffs. The [changelog](../CHANGELOG.md) keeps one entry for each.                                                                                          |
| `docs/screenshots/`                                                                                                                                                                        | Screenshots of WI-020 to WI-043, all of screens redrawn since.                                                                                                              |
| `docs/design-review/`                                                                                                                                                                      | The whole-app design review of 2026-10-21, fully implemented in WI-013 to WI-016. Its five principles are in the [brand system](product/brand-system.md#design-principles). |
| `docs/design/consistency-plan.md`                                                                                                                                                          | The consistency plan, superseded and implemented on 2026-10-21.                                                                                                             |
| `docs/product/v2-plan.md`, `docs/product/rumi-plan.md`                                                                                                                                     | The Version 2 plan (ADR-021) and the first Rumi plan (ADR-024), both complete.                                                                                              |
| `docs/product/user-stories.md`, `docs/product/user-flows.md`                                                                                                                               | Stories and flows frozen at WI-020, with the revision rule WI-094 replaced.                                                                                                 |
| `docs/architecture/data-flows.md`                                                                                                                                                          | Data flows frozen at WI-008; the [architecture document](architecture/SILSILA-ARCHITECTURE.md) holds the current ones.                                                      |
| `docs/engineering/non-functional-requirements.md`                                                                                                                                          | The NFR register frozen at WI-008.                                                                                                                                          |
| `scripts/r5-spike.ts`                                                                                                                                                                      | The one-off AI spike of 2026-10-27 (results in ADR-024).                                                                                                                    |
| `components.json`                                                                                                                                                                          | Unused shadcn CLI configuration.                                                                                                                                            |
| `public/brand/README.md`                                                                                                                                                                   | The pending artwork note, now in the [brand system](product/brand-system.md#pending-artwork).                                                                               |

## Handoffs since the cleanup

`docs/` keeps the last ten handoffs and `docs/WI-012-HANDOFF.md`, which the published curriculum links to. When a work item adds its handoff, the oldest of the ten leaves `main` in the same commit. Handoffs from WI-120 on are not in the archive tag (WI-111 to WI-119 are in both); git history keeps them. To read one, find the commit that removed it and show the file as it was just before:

```sh
git log --oneline --diff-filter=D -- docs/WI-158-HANDOFF.md   # the commit that removed it, for example 82b53ce
git show 82b53ce^:docs/WI-158-HANDOFF.md
```

Other files removed since the cleanup are read the same way.
