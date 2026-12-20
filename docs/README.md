# Engineering handbook

Silsila (formerly CareerOS) is a single-owner personal execution system, live at <https://usesilsila.me>. Version 2 (a Target, this week's goals, today's goals, one streak, Practice and Jobs as areas, Rumi as an agent with receipts and Undo) is live since 2026-12-12. This handbook describes the code that exists. The latest work item and the next step are at the top of `CLAUDE.md`; every change is in the [changelog](../CHANGELOG.md).

## Start here

1. [Run it locally](../README.md#run-it-locally), then the [contribution workflow](../CONTRIBUTING.md).
2. [Architecture](architecture/overview.md): runtime, code layers, read and write contracts, time storage.
3. [Features](architecture/features.md): what each part does and where it lives.
4. [Decision records](architecture/decisions.md): ADR-001 to ADR-043, append-only.
5. The [roadmap](product/ROADMAP.md): what Version 2 shipped, what is open, what could come next.

## Architecture

- [Overview](architecture/overview.md): runtime, layers, contracts, time storage.
- [Features](architecture/features.md): each feature, its code and the work items that shaped it.
- [Decision records](architecture/decisions.md): the ADRs.
- [Architecture for interviews](architecture/SILSILA-ARCHITECTURE.md) ([PDF](architecture/SILSILA-ARCHITECTURE.pdf)): C4, modules, ER, data flows, user flows, sequences, deployment, security, trade-offs.
- [Diagram sources](architecture/diagrams/): the Mermaid files the architecture document is built from (`node scripts/architecture-pdf.mjs`).
- [Rumi 2 and 3 architecture](architecture/rumi-2.md): layers, data flows and user flows of Rumi 2 and 3 (2026-10-31); Rumi as it is now is in features and ADR-042.

## Product

- [Roadmap](product/ROADMAP.md): Version 2 as shipped, the open owner steps and engineering items, what is not planned.
- [Release criteria](product/RELEASE-CRITERIA.md): the gates every merge passes and where the current release stands.
- [Onboarding](product/onboarding.md): sign-in and the owner's first days, from the first screen.
- [Brand system](product/brand-system.md): identity, tokens, type scale, copy rules, design principles, pending artwork.
- [V2 proposal](product/V2-PROPOSAL.md): the proposal of 2026-11-02, a record; the owner's order of 2026-12-02 replaced it.
- [Rumi 2 and 3 plan](product/rumi2-plan.md): the plan of 2026-10-31, a record; it shipped as WI-099 to WI-119.

## Operating

- [Deployment](engineering/deployment.md): Render and Supabase, and the local Docker rehearsal.
- [Environment](engineering/environment.md): every variable, what it does, where it is set.
- [Operations](engineering/operations.md): release checklist, scheduled jobs, alerts, imports, measuring a page's queries, incidents, rollback.
- [Backup and restore](engineering/backup-restore.md), including the personal database migration checklist.
- [Security](engineering/security.md) and the [security policy](../SECURITY.md).
- [Notifications and PWA](engineering/notifications-pwa.md): the inbox, Web Push and the installable app.
- [Google production setup](engineering/google-production.md): the OAuth client, consent and Calendar.

## Audits

- [Current-state audit](audits/SILSILA-COMPLETE-CURRENT-STATE-AUDIT.md): the audit of 2026-11-02 (WI-145). Its open items are ranked in the roadmap.
- [Audit traceability](audits/SILSILA-AUDIT-TRACEABILITY.md): how that audit connects to the one before it.

## Assets

- [README screenshots](assets/readme/): the screens shown in the repository's [README](../README.md).

## Handoffs

Each work item ends with `docs/WI-NNN-HANDOFF.md`: what changed, the gate results and the owner's steps. `docs/` keeps the last ten and WI-012's.

- [WI-012](WI-012-HANDOFF.md): the Roadmap is the tracker (kept because the published curriculum links to it).
- [WI-175](WI-175-HANDOFF.md): the landing page grows; six hours without use sign you out.
- [WI-176](WI-176-HANDOFF.md): the landing hero on a phone.
- [WI-177](WI-177-HANDOFF.md): the sign-in page says where the password goes.
- [WI-178](WI-178-HANDOFF.md): using it: speed, two goals, a shorter form, 12-hour times.
- [WI-179](WI-179-HANDOFF.md): the week's Big 3 and their tickets.
- [WI-180](WI-180-HANDOFF.md): one kind of goal, Done at its time, one move a week.
- [WI-181](WI-181-HANDOFF.md): speed, a typed Big 3, the Any day band, a floating menu.
- [WI-182](WI-182-HANDOFF.md): Done only once a goal's time is over, and Adjust time.
- [WI-183](WI-183-HANDOFF.md): Home and Goal by time, what is finished last, the streak's cheer.
- [WI-184](WI-184-HANDOFF.md): the streak comes back when asked; Roadmap's parts like Practice's patterns.

Older handoffs are under the archive tag (up to WI-119) or in git history (from WI-120); [HISTORY](HISTORY.md) says how to read them.

Stable identifiers: `WI-NNN` for work items and `ADR-NNN` for decisions. A changed decision gets a new ADR or a dated amendment; existing records are not rewritten.
