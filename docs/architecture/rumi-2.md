# Rumi: architecture, data flow and user flows

Companion to [the Rumi 2 and 3 plan](../product/rumi2-plan.md) and ADR-030 and ADR-042 in [decisions](decisions.md). This page started with Rumi 2 and 3 (WI-099 to WI-119, 2026-11-01) and describes Rumi as it is on 2026-12-12, after WI-162 (one tool registry, receipts, the day's verbs) and WI-167 (Stop, held cards, the answer limit). What the earlier design had and is gone: Rumi's model-written reminder lines (the only writer of a pending line was deleted in WI-163), "Rumi noticed" (deleted in WI-163) and `add_block` (retired in WI-162). The diagrams are Mermaid; the owner's approved pictures of the first design are `output/Silsila-Rumi-2-Architecture.pdf` (not committed). Feature by feature, see [features](features.md#rumi).

## 1. The shape, borrowed from Muse

Meta's Muse (September 2026) is a personal agent in five layers: channels (app, WhatsApp, glasses), an agent runtime (a cloud VM per user with host-side credentials and a safety supervisor), a model (Muse Spark: multimodal, tools, parallel agents), a memory the user can view and edit, and tools that act (browse, connected apps, email, purchases) with confirmation before consequential actions, plus a proactivity dial. Rumi keeps the shape and changes what sits in each layer: the orchestrator and the policy are deterministic code with tests, the model is one small pinned model on a zero-retention endpoint, the tools reach only the owner's own records, and Rumi never signs into the owner's accounts. The web is used for research only (Exa, code-built queries), never with the owner's personal data.

## 2. Rumi's layers in Silsila

```mermaid
flowchart TB
  subgraph Channels
    C1["Drawer on every page and /rumi with History"]
    C2["Home: the owner's own reminders; Goal: the week draft"]
    C3[Push: generic text, or the owner's own words for their reminder]
    C4[Voice in and out: browser APIs, after consent]
  end
  subgraph Orchestrator["Orchestrator (code decides)"]
    O1["Reminder job: processRumiReminders → plan / soon / late / wrap from the records, fixed Hinglish templates, quiet hours, no model call"]
    O2["Chat loop: askRumi, one run per requestId, up to 6 rounds, 12-message history, seen ids, Stop, the last round answers only"]
  end
  subgraph Policy["Policy (ADR-022, 024, 030, 042)"]
    P1["Allowlist reads; never-read list (notes, check-in notes, reflections, compensation, contacts); non-study goals as busy; hidden areas and Study-AI-off roadmaps out"]
    P2["Write and card classes from the registry; owner lock; a receipt with Undo; caps (2 changes an answer, 60 a day; 60 answers an hour and 300 a day; the owner's monthly limit); Ask first; claimsCard; provider must be Google or AI is off"]
  end
  subgraph Tools["Tools: registry.ts, the only way to data"]
    T1["11 reads: get_today, get_goals, get_schedule, get_activity, get_roadmaps, get_practice, get_jobs, get_patterns, get_prep_docs, find_problems, find_items (ids, 4,000 characters)"]
    T2["11 writes at once + receipt: add_note, rest_today, add_goal, start_goal, finish_goal, log_work, move_goal, add_application, remember, set_reminder, cancel_reminder"]
    T3["12 cards + one press, and the plan card propose_blocks"]
    T4["Research, outside the loop: prep docs and the interview-invite research (Exa, code-built queries)"]
  end
  subgraph Gateway["Model gateway"]
    G1["callModel / ask: OpenRouter → anthropic/claude-haiku-5.5 on google-vertex/global, zdr, data_collection deny, stream clocks, daily provider check, content-free ledger"]
  end
  subgraph Memory["Memory: Rumi knows"]
    M1["4 kinds (goal, habit, preference, situation), source owner or Rumi, from the owner's messages only, caps 40 / 25, expiry, Forget all"]
  end
  subgraph Stores["PostgreSQL, owner-scoped"]
    S1[Plans, goals, sessions, week goals, roadmap, practice, jobs]
    S2[Conversations: answers, receipts, cards, seen ids]
    S3[NotificationLog: inbox, reminders]
    S4[AgentMemory]
    S5[AiUsage ledger]
  end
  Channels --> Orchestrator --> Policy --> Tools
  Tools --> Gateway
  Tools --> Stores
  Orchestrator --> Memory --> Gateway
  Gateway --> Stores
```

Safety net at every layer: `owner()` from the server session only; the owner row lock; idempotent `requestId`s; a receipt with Undo for every change, claimed once under the lock; Undo sealed by the server (WI-167); reminders that never depend on the model; a provider mismatch blocks AI; content-free logs.

## 3. Data flow diagrams

### Level 0, context

```mermaid
flowchart LR
  Owner["Owner (browser, phone PWA)"]
  Speech["Browser speech service (Google / Apple), on consent"]
  Cron["cron-job.org"]
  OR["OpenRouter → Haiku 5.5 (ZDR)"]
  Exa["Exa web search (research only)"]
  Push["Web Push service"]
  GCal["Google Calendar (the Silsila calendar only)"]
  S(("Silsila + Rumi"))
  Owner -- "questions, voice transcript, presses, Undo, Stop, settings" --> S
  S -- "answers, receipts, cards, reminders, the memory list" --> Owner
  Speech -- "audio → text (never stored by Silsila)" --> Owner
  Cron -- "process notifications, sync" --> S
  S -- "allowlisted reads as data, the owner's messages, the persona" --> OR
  OR -- "one answer / tool calls / memories JSON" --> S
  S -- "company, role, round type, topics (no personal data)" --> Exa
  Exa -- "results, sources" --> S
  S -- "generic text and a path; the owner's own words for their reminder" --> Push
  S <-- "dated goals ↔ events" --> GCal
```

Never leaves Silsila: notes, check-in notes, interview reflections, compensation, recruiter contacts, goal names on the lock screen, audio, the invite text (parsed, not stored).

### Level 1, processes and stores

```mermaid
flowchart LR
  Owner[Owner]
  Cron[Cron]
  P1(("P1 Reminder job: templates"))
  P2(("P2 Chat loop: askRumi"))
  P3(("P3 Reads: runTool, allowlist"))
  P4(("P4 Changes: writes at once, cards"))
  P5(("P5 Memory: extract, dedupe"))
  P6(("P6 Model: callModel / ask"))
  P7(("P7 Push: generic"))
  P8(("P8 Research: prep docs, Exa"))
  D1[("D1 Records: plans, goals, sessions, week goals, jobs, practice, roadmap")]
  D2[("D2 AgentMemory")]
  D3[("D3 Conversations: receipts, cards, seen ids")]
  D4[("D4 NotificationLog: inbox, reminders")]
  D5[("D5 AiUsage: cost, no content")]
  OR[OpenRouter]
  Owner -- "message / press / Undo / Stop" --> P2
  P2 -- "answer, receipts, cards" --> Owner
  Cron -- tick --> P1
  P1 -- "reads by code" --> D1
  P1 -- "rows from fixed templates" --> D4
  P2 -- "tool calls" --> P3
  P2 -- "change args (ids seen)" --> P4
  P3 -- "allowlisted fields" --> D1
  P4 -- "in-lock services" --> D1
  P2 -- "messages + persona + memory" --> P6
  P8 -- "searches (company, role)" --> P6
  P8 --> D1
  P5 -- "the owner's messages only" --> P6
  P6 <--> OR
  P6 -- "cost per call" --> D5
  P2 --> D3
  P2 --> P5
  P5 --> D2
  D4 -- "generic text" --> P7
```

Only P6 touches the model. The reminder job (P1) never calls it: its rows are fixed templates filled from the records, made inside the owner lock, and pushed after.

## 4. User flows

### UF1 · A reminder → an action

```mermaid
flowchart TD
  A[Cron tick, every minute] --> B{"remindersDue: plan an hour before the first goal · soon 30 min before · late 10 min after a start with nothing recorded"}
  B -- "nothing due, rest day, closed day, session running" --> Z[nothing, no row]
  B -- due --> C["row from a fixed Hinglish template, keyed once (rumi-plan, rumi-soon-id, rumi-late-id)"]
  C --> D{quiet hours?}
  D -- yes --> E[in the bell only]
  D -- no --> F[bell + push with a generic line]
  E --> G[Home: Start · Done · Move]
  F --> G
```

### UF2 · A voice question → a change

```mermaid
flowchart TD
  A[Mic or Talk after consent → transcript] --> B[the owner reads, presses Send]
  B --> C[loop: read tools with ids, decide]
  C --> D{class in the registry}
  D -- "write, Ask first off" --> E["at once, through the page's in-lock service · receipt with Undo"]
  D -- "card, or any change with Ask first on" --> F[card naming what it acts on, one primary]
  F --> G[press → re-check under the lock → apply → receipt with Undo]
  E --> H[Undo, once]
  G --> H
  H --> I[memory extraction after the answer]
```

### UF3 · An interview invite → deep research → a plan

```mermaid
flowchart TD
  A["'Company X ka interview aaya' + the invite text (sent only when ticked)"] --> B[parse: rounds, dates, format]
  B --> C[code builds the searches: company + round type + topics]
  C --> D[Exa results → numbered sources, official domain first, https only]
  D --> E[doc: what this round asks, what to study, mapped to roadmap items and problems]
  E --> F[plan until the date, free slots only, one card a day]
  F --> G[Add to plan · prep items ticked]
```

### UF4 · "What should I do now?"

```mermaid
flowchart TD
  A["'Ab kya karun?'"] --> B[get_goals: what is on or next, the week's goals, job steps]
  B --> C{something to start?}
  C -- "a goal on or next" --> D[offer_start card: Start]
  C -- "none on; open week goals" --> D
  C -- "nothing planned" --> E[the current study's next problem as the card]
  D --> F[press → startGoalIn → Focus · Cancel for one minute]
  E --> F
```

### UF5 · The week draft

```mermaid
flowchart TD
  A["Goal, next week shown and planned"] --> B["inputs by code: the Target and its date, routines as busy, interviews, WEEKLY_MIX, 4 weeks of patterns"]
  B --> C[Rumi drafts up to 8 goals a day in free slots, checkBlocks]
  C --> D[one card per day: change a time, drop, add]
  D --> E[Add N goals · Undo]
  E --> F[routines never edited]
```

## 5. What a second user would need

Already product-grade: every query is owner-scoped (`owner()` from the server session; the security test files guard it), export of every record, the privacy page, content-free logs, zero-retention AI, generic push, idempotent generation, append-only history, the owner lock, sealed Undo, the CI gate, daily encrypted backups and the uptime check. Since WI-153 a new workspace can be anyone's shape (the areas, the first screen, everyday kinds), while sign-in stays the owner's alone. What changes when access opens: sign-in for any verified Google account (invite codes first), per-user AI caps and budgets, billing and terms, the Google Calendar scope review, a consent flow for AI and voice, paid Render and Supabase tiers, shared rate limits (they live in process memory today), an admin page and error tracking. Rumi's own code does not change: every part of it is already per user.
