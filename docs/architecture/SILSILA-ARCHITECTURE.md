# Silsila architecture

The architecture of Silsila as it exists on 2026-12-12 (`main` after WI-168, release 4.0.0: Version 2, WI-147 to WI-168). It was first written on 2026-11-02 for release 3.1.0 and brought up to date after Version 2 and the final audit of 2026-12-11 (fixed in WI-166 to WI-168). Every statement here is drawn from the repository; where something is configured outside it (hosting dashboards, schedulers), that is said. The diagrams are generated from the editable sources in [`diagrams/`](diagrams/) and are repeated in this file so it reads on GitHub; the PDF is built from this file by `node scripts/architecture-pdf.mjs`.

## 1. Overview

### Product purpose

Silsila is a private, single-owner execution system. It answers one question every day: what did I plan, and what actually happened? Its shape since Version 2 is a Target, this week's goals and today's goals (ADR-036): weekly routines become dated goals, sessions record real time, a streak is counted from the records on all seven days (ADR-035), and each week is closed on Progress (ADR-039). Practice (DSA on a ladder the owner sets) and Jobs (applications with their interview rounds) are optional areas (ADR-037). Rumi, an assistant inside the app, reads the owner's records, makes the day's changes at once with a receipt and Undo, and proposes bigger ones as cards (ADR-042).

Live at <https://usesilsila.me> since 2026-10-20. One owner, by design: the sign-in refuses a second account and a database that already belongs to someone else.

### Architecture classification

**A modular monolith with a layered core**, deployed as one Next.js container over one PostgreSQL database (ADR-001).

- _Monolith_: one deployable, one database, one transaction boundary. There are no services, queues or workers; scheduled work is two HTTP endpoints called by external schedulers.
- _Modular_: 36 feature folders under `src/features/`, each with pure rules (`domain.ts`), owner-scoped reads and locked writes (`service.ts`), Server Actions (`actions.ts`), loaders (`page-data.ts`) and its components.
- _Layered_: pages and route handlers call feature services; features call a small **kernel** (`src/lib`, `src/server/lock.ts`, `src/server/action.ts`) that never imports a feature. A test (`tests/boundaries.test.ts`) enforces the kernel rule, that pages never query the database, that Zod stays off client components outside a fixed list, that feature dependencies only shrink, and that every exported Server Action hands its errors to the shared runner.

It is not a strict hexagonal or clean architecture: services call Prisma directly, and 9 pairs of features still import each other (listed in the boundaries test; the list may only shrink; it was 13 on 2026-11-02).

### Technology stack

| Layer        | Choice                                                                                                                   |
| ------------ | ------------------------------------------------------------------------------------------------------------------------ |
| Runtime      | Node.js 24 in a Docker image (`node:24-bookworm-slim`), `next start`                                                     |
| Framework    | Next.js 16.4.6 App Router, React 19, Server Components by default, Server Actions for forms, webpack build               |
| Language     | TypeScript, strict; Zod 4 for every input                                                                                |
| Data         | PostgreSQL 17 through Prisma 7 and `@prisma/adapter-pg`; 46 models, 32 enums, 43 versioned SQL migrations                |
| Styling      | Tailwind 4 on Silsila's tokens for every page (shared looks under `look:`), two CSS Modules                              |
| Time         | date-fns and date-fns-tz; owner's IANA zone (America/Toronto)                                                            |
| Tests        | Vitest (223 files, 1,402 tests at WI-168, database suites on a disposable PostgreSQL), Playwright with axe (35 journeys) |
| Hosting      | Render (app), Supabase (database), cron-job.org and GitHub Actions (schedulers), Better Stack (monitor)                  |
| Integrations | Google OIDC, Google Calendar API, OpenRouter (Claude Haiku 5.5 on Vertex, zero data retention), Web Push, browser speech |

### Design principles visible in the code

1. **Planned and actual are different records.** `RoutineBlock` → `DailyPlan` → `TimeBlock` → `ActualSession`; nothing derives one from another (ADR-002).
2. **The owner comes from the server session only.** `owner()` in `src/server/db.ts` resolves the cookie; no id from the browser is ever trusted.
3. **Writes are serialised per owner.** Multi-row changes run in a transaction that first locks the owner's `User` row (`locked()` in `src/server/lock.ts`), and idempotency comes from unique keys.
4. **Calendar days are labels, instants are UTC.** SQL `DATE` for days, `timestamptz` for moments, every session pinned to `TimeZone=UTC` (ADR-003, ADR-009).
5. **History is append-only.** Attempts, activities, job activities and stage history are never edited.
6. **Undo over confirmation.** Server Actions return an Undo payload that `src/features/undo/service.ts` replays, checked against its own schema and the owner; since WI-167 the server seals it (`src/server/undo-seal.ts`) so it runs once, within fifteen minutes.
7. **AI reads and writes through the same services and never sees private fields.** Rumi's tools are declared once in a registry; reads are owner-scoped, and changes call the in-lock form of the service the page's button calls; notes, reflections, compensation and contacts are never read (ADR-024, ADR-042).
8. **Counted, not stored.** The streak, a week's number and phase progress are computed from the records; only the owner's own acts (a bridge, a mark, a ladder step) are rows (ADR-035, ADR-038).

### Evolution

| Period                   | Work items               | What changed in the architecture                                                                                                                                        |
| ------------------------ | ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-09-23 to 2026-10-20 | WI-001 to WI-026 (1.0.0) | Monolith on PostgreSQL, planned vs actual, UTC sessions and the legacy repair, Google Calendar sync, sign-in and Web Push, Heroku then Render + Supabase, live          |
| 2026-10-25 to 2026-10-31 | WI-027 to WI-098 (2.0.0) | Today as an agenda, Focus, Close the Day, the roadmap and curriculum, the revision ladder, the AI engine with a pinned provider, Rumi 1                                 |
| 2026-10-31 to 2026-11-01 | WI-099 to WI-119 (3.0.0) | Rumi 2 and 3: memory, lines, small writes with Undo, cards, voice, streaming answers                                                                                    |
| 2026-11-02 to 2026-11-03 | WI-120 to WI-146 (3.1.0) | The audit's clean-up: one action runner, the kernel and boundaries, page loaders, service splits, retention, ops safety, Tailwind for new UI, Talk with Rumi, the audit |
| 2026-12-02 to 2026-12-07 | WI-147 to WI-161 (4.0.0) | Version 2: Practice as one workspace, one-tap logging, the streak, Rumi's reminders, one shape (Target, week, today), areas, every screen reviewed and redrawn          |
| 2026-12-08 to 2026-12-12 | WI-162 to WI-168 (4.0.0) | Rumi's registry and receipts, Settings as rows, the dead code deleted, the final audit (quiet hours, the Undo seal, per-phase marks, the type scale, 404s)              |

### Current limitations

- One owner by design; scaling to many users would need tenancy, a shared rate limiter and a job runner.
- Free hosting tiers: a sleeping instance, 0.1 CPU, a 500 MB database, app (Ohio) and database (Canada Central) in different regions, so every statement is a cross-region round trip.
- Rate limits, the snapshot cache, the Undo seal's key and Rumi's Stop registry live in process memory; a second instance would not share them, and a restart ends the Undos still on screen.
- Voice recognition is the browser's own (Google or Apple), outside the zero-retention AI path, behind consent.

## 2. C4 model

### System context

<!-- diagram: c4-context -->

```mermaid
flowchart TB
  owner(["Owner<br/>(one person, phone and desktop)"])
  silsila["Silsila<br/>Next.js app at usesilsila.me<br/>goals, records, streak, practice, roadmap, jobs, Rumi"]
  google_id["Google Identity<br/>OIDC sign-in"]
  gcal["Google Calendar API<br/>one app-created calendar"]
  openrouter["OpenRouter<br/>Haiku 5.5 on Vertex, zero data retention<br/>Exa web search for prep docs"]
  push["Browser push services<br/>FCM, Mozilla, Apple, WNS"]
  cron["Schedulers<br/>cron-job.org + GitHub Actions"]
  monitor["Better Stack monitor<br/>+ GitHub uptime workflow"]
  speech["Browser speech<br/>(recognition: Google or Apple)"]
  owner -- "HTTPS pages, forms, Rumi stream" --> silsila
  owner -- "voice (opt-in)" --> speech
  silsila -- "PKCE code exchange, ID token" --> google_id
  silsila -- "events of the dedicated calendar" --> gcal
  gcal -- "push webhook (signal only)" --> silsila
  silsila -- "chat and tools (never notes, reflections, compensation, contacts)" --> openrouter
  silsila -- "encrypted Web Push, generic text" --> push
  push --> owner
  cron -- "Bearer CRON_SECRET" --> silsila
  monitor -- "GET /api/health" --> silsila
```

<!-- /diagram -->

The owner is the only person. Google provides identity and the one calendar Silsila creates; OpenRouter provides the language model; browsers' push services deliver notifications; two schedulers call the cron endpoints; monitors read the health endpoint.

### Containers

<!-- diagram: c4-container -->

```mermaid
flowchart TB
  browser["Browser / Home Screen app<br/>React 19 client islands, service worker sw.js"]
  subgraph render["Render web service (Docker, Ohio, free tier)"]
    proxy["proxy.ts<br/>session gate, CSP nonce, rate limits, cron bearer, %00 → 404"]
    rsc["App Router pages<br/>Server Components + page-data loaders"]
    actions["Server Actions<br/>runAction / failure, owner(), sealed Undo"]
    api["Route handlers<br/>/api/rumi/ask (NDJSON), cron, webhook, export, health"]
    features["Feature modules<br/>domain.ts (pure) + service.ts (writes)"]
    kernel["Kernel<br/>lib/ (time, day, copy, categories) · server/lock.ts · server/action.ts · memo · undo-seal"]
  end
  db[("Supabase PostgreSQL 17<br/>Canada Central, session pooler<br/>46 models, TimeZone=UTC")]
  ext["Google OIDC · Google Calendar · OpenRouter · push services"]
  browser --> proxy --> rsc
  proxy --> actions
  proxy --> api
  rsc --> features
  actions --> features
  api --> features
  features --> kernel
  features -- "Prisma 7 + pg adapter" --> db
  features --> ext
```

<!-- /diagram -->

There is one application container and one database. Inside the container, `src/proxy.ts` runs before every request: it resolves the session for private routes, sets a per-request CSP nonce, applies rate limits to public endpoints, checks the bearer secret on the two cron endpoints, and answers 404 to an address containing `%00` (WI-166).

### Components (feature modules)

<!-- diagram: c4-component -->

```mermaid
flowchart TB
  subgraph composite["Composite screens"]
    today["today (Home, the bell)"] --- progress[progress] --- agent["agent (Rumi)"] --- command[command] --- settings[settings]
  end
  subgraph core["Core domains"]
    schedule[schedule] --- execution[execution] --- quicklog[quicklog] --- closeday[close-day]
    week["week (goals, close)"] --- goals["goals (Target)"] --- streak[streak]
    dsa["dsa (Practice)"] --- drills[drills] --- roadmap[roadmap] --- curriculum[curriculum]
    jobs[jobs] --- prep[prep]
    review["review (URL)"] --- lookback["look-back, day-print (URL)"] --- learning["learning (URL)"]
  end
  subgraph delivery["Delivery and integrations"]
    reminders[reminders] --- notifications[notifications] --- nudges["nudges (quiet hours, rest day)"] --- push[push]
    calendar["calendar (Google)"] --- ai["ai (engine, limit)"] --- listen[listen]
  end
  subgraph cross["Cross-cutting"]
    undo[undo] --- deletes[deletes] --- notes[notes] --- auth[auth] --- areas[areas] --- account[account] --- attention[attention]
  end
  kernel["Kernel: src/lib + server/lock + server/action + server/undo-seal"]
  composite --> core
  composite --> delivery
  core --> kernel
  delivery --> kernel
  cross --> kernel
  agent --> ai
  core --> calendar
```

<!-- /diagram -->

## 3. Module architecture

Each feature folder follows the same recipe: `domain.ts` (pure functions and Zod schemas, unit-tested without a database), `service.ts` or split service modules (owner-scoped reads, writes inside `locked()`), `actions.ts` (`'use server'`, through `runAction`), `page-data.ts` (the page's loader) and components.

| Module                                   | Responsibility                                                                                                                           | Main code                                                   | Depends on                                                                     |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------ |
| schedule                                 | Routines, dated plans, goals (blocks), generation today → Sunday, Prepare next week, editing, the launcher                               | `features/schedule/`                                        | week, execution, deletes, areas, calendar (sync soon)                          |
| execution                                | Sessions: start, pause, resume, complete, a one-minute cancel; Focus                                                                     | `features/execution/`                                       | schedule, week                                                                 |
| quicklog                                 | Start on a problem, a lesson or a goal; How did it go?; Log what I did; a day's goals; the Goal board                                    | `features/quicklog/`                                        | schedule, execution, week, dsa, calendar                                       |
| week, goals                              | This week's goals and their entries, fulfilment, Carry and Drop, closing the week; the Target                                            | `features/week/`, `features/goals/`                         | kernel                                                                         |
| streak, progress                         | The streak counted from the records, bridges, restart; Progress and its sections                                                         | `features/streak/`, `features/progress/`                    | schedule, execution (streak); week, streak, look-back, review, jobs (progress) |
| close-day                                | Closing a day: each open goal Done, Let go or moved                                                                                      | `features/close-day/`                                       | schedule, execution, nudges, calendar                                          |
| today                                    | Home's loader and four states, the bell, the first screen                                                                                | `features/today/`                                           | most features' reads                                                           |
| dsa, drills                              | Practice: problems, append-only attempts, the owner's ladder, per-phase marks, the pattern quiz                                          | `features/dsa/`, `features/drills/`                         | roadmap (lessons), week, quicklog                                              |
| roadmap, curriculum                      | Roadmaps and parts, the item row, revision per roadmap, ready roadmaps, imports                                                          | `features/roadmap/`, `features/curriculum/`                 | dsa (items follow Practice), week, quicklog, ai, listen                        |
| learning                                 | Learn subjects and topics (reachable by URL only)                                                                                        | `features/learning/`                                        | kernel                                                                         |
| jobs, prep                               | Applications, moves, stage history, rounds and their goals, How did it go?, job steps, the funnel, prep docs, invites, debriefs, mocks   | `features/jobs/`, `features/prep/`                          | schedule, calendar, attention, ai, agent                                       |
| review, look-back, day-print             | Closing the week's record, one closed week, months of records, a print of a closed day                                                   | `features/review/` etc.                                     | schedule, week, streak, agent                                                  |
| agent (Rumi)                             | The registry, the chat loop, reads, writes with receipts, cards, memory, voice, page context, Stop                                       | `features/agent/`, `app/api/rumi/ask/`                      | ai, most features' services                                                    |
| ai, listen                               | Model calls, the ledger and the owner's monthly limit, the pinned provider check; Grill Me, Listen                                       | `features/ai/`, `features/listen/`                          | kernel                                                                         |
| reminders, notifications, nudges, push   | Rumi's reminders from templates, the owner's own reminder, the durable inbox, quiet hours and the rest day, Web Push delivery, retention | `features/reminders/` etc.                                  | week, streak, today, dsa, jobs, roadmap                                        |
| calendar                                 | Google Calendar OAuth, sync (lease, push, pull, conflicts), webhook, watch channels                                                      | `features/calendar/`                                        | schedule                                                                       |
| areas, account                           | Practice and Jobs as switches, the timezone with its preview                                                                             | `features/areas/`, `features/account/`                      | streak                                                                         |
| undo, deletes, notes, command, attention | Undo kinds, deletes with Undo, quick notes, the ⌘K bar, the bell's rows                                                                  | `features/undo/` etc.                                       | the features they act on                                                       |
| auth, settings                           | Sign-in, sessions, Settings' loader and groups                                                                                           | `features/auth/`, `features/settings/`, `server/session.ts` | kernel, the features they set                                                  |

The kernel: `src/lib/time.ts` (`dayKey`, `localInstant`, `repeatedInstant`, `dayBounds`, `hhmm`, `longDate`), `src/lib/day.ts` (`checkDay`, `shiftDay`, `weekDays`, `weekOf`, `isSunday`), `src/lib/categories.ts`, `src/lib/copy.ts` (`BANNED_WORDS`, `plural`), `src/lib/cookie.ts`, `src/lib/action-state.ts`, `src/server/lock.ts` (`locked`), `src/server/action.ts` (`runAction`, `failure`, `sealed`). `src/server/undo-seal.ts` (`sealUndo`, `claimUndo`) sits beside them.

## 4. Database architecture

PostgreSQL 17 holds everything durable. The schema has 46 models, drawn below in seven groups (the `WeekGoal` model keeps its first table name, `WeeklyPriority`). Every owner row carries `userId` with `ON DELETE CASCADE` from `User`, so the owner's data lives and goes together; links between records use `SET NULL` so deleting one record never deletes another owner record by accident.

Every owner table also carries `userId` → `User` with `ON DELETE CASCADE`; to keep the diagrams readable, that link is drawn only in the last two, where it is the only one, and for `PatternCompletion`, whose key includes it.

### Planning and execution

<!-- diagram: er-plan -->

```mermaid
erDiagram
  Goal {
    string id PK
    string title
    enum status
    date targetDate
  }
  RoutineBlock {
    string id PK
    int weekdays
    string startLocal
    string endLocal
    string title
    string goalId FK
  }
  DailyPlan {
    string id PK
    date date
  }
  TimeBlock {
    string id PK
    string dailyPlanId FK
    string goalId FK
    string title
    timestamptz plannedStart
    timestamptz plannedEnd
    enum status
    string routineKey
    date occurrenceDate
    string interviewRoundId FK
    string dsaProblemId FK
    string roadmapItemId FK
    string weekGoalId FK
  }
  ActualSession {
    string id PK
    string taskId FK
    string goalId FK
    timestamptz startedAt
    timestamptz endedAt
  }
  DailyCheckIn {
    string id PK
    string dailyPlanId UK
    timestamptz completedAt
  }
  InterviewRound {
    string id PK
  }
  DsaProblem {
    string id PK
  }
  RoadmapItem {
    string id PK
  }
  WeekGoal {
    string id PK
  }
  Goal |o--o{ RoutineBlock : "goalId"
  DailyPlan ||--o{ TimeBlock : "dailyPlanId"
  Goal |o--o{ TimeBlock : "goalId"
  InterviewRound |o--o| TimeBlock : "interviewRoundId"
  DsaProblem |o--o{ TimeBlock : "dsaProblemId"
  RoadmapItem |o--o{ TimeBlock : "roadmapItemId"
  WeekGoal |o--o{ TimeBlock : "weekGoalId"
  TimeBlock |o--o{ ActualSession : "taskId"
  Goal |o--o{ ActualSession : "goalId"
  DailyPlan ||--o{ DailyCheckIn : "dailyPlanId"
```

<!-- /diagram -->

### The week, the streak, notes and Google Calendar

<!-- diagram: er-review-calendar -->

```mermaid
erDiagram
  WeekGoal {
    string id PK
    date weekStart
    string title
    boolean listed
    date day
    int target
    string dsaProblemId FK
    string roadmapItemId FK
    string goalId FK
    string carriedFromId FK
    timestamptz completedAt
    timestamptz settledAt
  }
  WeekGoalEntry {
    string id PK
    string weekGoalId FK
    date day
    int count
    string requestId
  }
  WeeklyReview {
    string id PK
    date weekStart
    timestamptz completedAt
  }
  StreakRepair {
    string id PK
    date day
    string reason
  }
  QuickNote {
    string id PK
  }
  CalendarConnection {
    string id PK
    string userId UK
    enum status
  }
  CalendarWatchChannel {
    string id PK
    string connectionId FK
    string channelId UK
    string tokenHash
  }
  CalendarSyncConflict {
    string id PK
    string timeBlockId FK
    enum status
  }
  Goal {
    string id PK
  }
  DsaProblem {
    string id PK
  }
  RoadmapItem {
    string id PK
  }
  TimeBlock {
    string id PK
  }
  WeekGoal ||--o{ WeekGoalEntry : "weekGoalId"
  WeekGoal |o--o| WeekGoal : "carriedFromId"
  WeeklyReview |o--o{ WeekGoal : "reviewId (before WI-152)"
  Goal |o--o{ WeekGoal : "goalId"
  DsaProblem |o--o{ WeekGoal : "dsaProblemId"
  RoadmapItem |o--o{ WeekGoal : "roadmapItemId"
  CalendarConnection ||--o{ CalendarWatchChannel : "connectionId"
  TimeBlock ||--o{ CalendarSyncConflict : "timeBlockId"
```

<!-- /diagram -->

### Practice

<!-- diagram: er-practice -->

```mermaid
erDiagram
  DsaTopic {
    string id PK
    string name UK
    int ordering
  }
  DsaProblem {
    string id PK
    string title
    string topicId FK
    enum phase
    enum confidence
    date revisionStartedOn
    string revisionOutcomes
    date nextRevisionAt
    int attemptsCount
  }
  DsaAttempt {
    string id PK
    string problemId FK
    string requestId
    timestamptz attemptedAt
    enum confidenceAfter
    string actualSessionId FK
  }
  PatternCompletion {
    string userId PK
    string topicId PK
    enum phase PK
    timestamptz completedAt
  }
  User {
    string id PK
    string currentDsaTopicId FK
    enum currentDsaPhase
  }
  Resource {
    string id PK
    string title
    enum type
    string problemId FK
    string learningTopicId FK
    string goalId FK
    string jobApplicationId FK
  }
  ActualSession {
    string id PK
  }
  LearningTopic {
    string id PK
  }
  Goal {
    string id PK
  }
  JobApplication {
    string id PK
  }
  DsaTopic ||--o{ DsaProblem : "topicId"
  DsaProblem ||--o{ DsaAttempt : "problemId"
  ActualSession |o--o{ DsaAttempt : "actualSessionId"
  DsaTopic ||--o{ PatternCompletion : "topicId"
  User ||--o{ PatternCompletion : "userId"
  DsaTopic |o--o{ User : "currentDsaTopicId"
  DsaProblem |o--o{ Resource : "problemId"
  LearningTopic |o--o{ Resource : "learningTopicId"
  Goal |o--o{ Resource : "goalId"
  JobApplication |o--o{ Resource : "jobApplicationId"
```

<!-- /diagram -->

### Roadmap and learning

<!-- diagram: er-roadmap-learning -->

```mermaid
erDiagram
  Roadmap {
    string id PK
    string title
    string key
    enum surface
    boolean curriculum
    boolean revisionOn
    string goalId FK
  }
  RoadmapItem {
    string id PK
    string roadmapId FK
    string section
    enum kind
    string title
    string slug
    enum status
    enum practiceRole
    date revisionStartedOn
    date nextRevisionAt
  }
  RevisionCard {
    string id PK
    string roadmapItemId FK
  }
  LearningSubject {
    string id PK
    string name
    enum status
    string goalId FK
  }
  LearningTopic {
    string subjectId FK
    string id PK
    string title
    enum status
    string goalId FK
    string parentId FK
  }
  LearningActivity {
    string id PK
    string topicId FK
    string requestId
    string actualSessionId FK
  }
  CurriculumBundle {
    string id PK
  }
  Goal {
    string id PK
  }
  DsaProblem {
    string id PK
  }
  DsaTopic {
    string id PK
  }
  ActualSession {
    string id PK
  }
  Goal |o--o{ Roadmap : "goalId"
  Roadmap ||--o{ RoadmapItem : "roadmapId"
  LearningTopic |o--o{ RoadmapItem : "learningTopicId"
  DsaProblem |o--o{ RoadmapItem : "dsaProblemId"
  DsaTopic |o--o{ RoadmapItem : "dsaTopicId"
  RoadmapItem ||--o{ RevisionCard : "roadmapItemId"
  Goal |o--o{ LearningSubject : "goalId"
  LearningSubject ||--o{ LearningTopic : "subjectId"
  Goal |o--o{ LearningTopic : "goalId"
  LearningTopic |o--o{ LearningTopic : "parentId"
  LearningTopic ||--o{ LearningActivity : "topicId"
  ActualSession |o--o{ LearningActivity : "actualSessionId"
```

<!-- /diagram -->

### Jobs and interview preparation

<!-- diagram: er-jobs -->

```mermaid
erDiagram
  JobApplication {
    string id PK
    string company
    string role
    string source
    enum stage
  }
  JobActivity {
    string id PK
    string applicationId FK
    enum type
    timestamptz occurredAt
    string interviewRoundId FK
    string requestId
  }
  InterviewRound {
    string id PK
    string applicationId FK
    string title
    enum type
    timestamptz scheduledStart
    string timezone
    enum status
  }
  InterviewPrepItem {
    string id PK
    string roundId FK
    enum kind
    string title
    timestamptz completedAt
    string learningTopicId FK
    string dsaProblemId FK
  }
  InterviewPrepDoc {
    string id PK
    string applicationId FK
    string company
    string role
    json content
    int costMicros
  }
  LearningTopic {
    string id PK
  }
  DsaProblem {
    string id PK
  }
  DsaTopic {
    string id PK
  }
  JobApplication ||--o{ JobActivity : "applicationId"
  InterviewRound |o--o{ JobActivity : "interviewRoundId"
  JobApplication ||--o{ InterviewRound : "applicationId"
  InterviewRound ||--o{ InterviewPrepItem : "roundId"
  LearningTopic |o--o{ InterviewPrepItem : "learningTopicId"
  DsaProblem |o--o{ InterviewPrepItem : "dsaProblemId"
  DsaTopic |o--o{ InterviewPrepItem : "dsaTopicId"
  JobApplication ||--o{ InterviewPrepDoc : "applicationId"
```

<!-- /diagram -->

### Rumi and AI

<!-- diagram: er-rumi -->

```mermaid
erDiagram
  User {
    string id PK
    string email UK
    string timezone
  }
  AgentConversation {
    string id PK
    string userId FK
    string title
  }
  AgentMessage {
    string id PK
    string conversationId FK
    string userId FK
    enum role
    string content
  }
  AgentMemory {
    string id PK
    string userId FK
    string text
    enum kind
    enum source
    date expiresAt
    string messageId FK
  }
  AgentSetting {
    string userId PK
  }
  AiSetting {
    string userId PK
  }
  AiUsage {
    string id PK
    string userId FK
    enum feature
    int costMicros
  }
  NoticedAnswer {
    string id PK
    string userId FK
    string key
    string kind
  }
  User ||--o{ AgentConversation : "userId"
  AgentConversation ||--o{ AgentMessage : "conversationId"
  User ||--o{ AgentMessage : "userId"
  User ||--o{ AgentMemory : "userId"
  AgentMessage |o--o{ AgentMemory : "messageId"
  User ||--o{ AgentSetting : "userId"
  User ||--o{ AiSetting : "userId"
  User ||--o{ AiUsage : "userId"
  User ||--o{ NoticedAnswer : "userId"
```

<!-- /diagram -->

### Sign-in, notifications and platform

<!-- diagram: er-platform -->

```mermaid
erDiagram
  User {
    string id PK
    string email UK
    string timezone
    boolean practiceOn
    boolean jobsOn
    boolean remindPlan
    boolean remindGoal
    boolean remindWrap
    boolean remindOwn
    boolean rumiAsksFirst
    string activeGoalId FK
  }
  Session {
    string id PK
    string userId FK
    string tokenHash UK
    timestamptz expiresAt
  }
  PushSubscription {
    string id PK
    string userId FK
    string endpoint UK
  }
  NotificationPreference {
    string id PK
    string userId FK
    enum type
    string timezone
  }
  NotificationLog {
    string id PK
    string userId FK
    enum type
    string title
    timestamptz scheduledFor
    timestamptz readAt
    timestamptz sentAt
    boolean inAppOnly
    string dedupeKey UK
  }
  StudyNudgeSetting {
    string id PK
    string userId UK
    string quietStart
    string quietEnd
  }
  JobRun {
    string name PK
    timestamptz lastSucceededAt
  }
  MaintenanceRecord {
    string id PK
  }
  User ||--o{ Session : "userId"
  User ||--o{ PushSubscription : "userId"
  User ||--o{ NotificationPreference : "userId"
  User ||--o{ NotificationLog : "userId"
  User ||--o| StudyNudgeSetting : "userId"
```

<!-- /diagram -->

### Constraints that carry the rules

| Rule                                                                               | Where it is enforced                                                                                                                       |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| A routine is generated once per day                                                | `TimeBlock @@unique([routineKey, occurrenceDate])`                                                                                         |
| One plan per owner per day                                                         | `DailyPlan @@unique([userId, date])`                                                                                                       |
| At most one running session per owner                                              | partial unique index `one_running_session_per_user` on `ActualSession(userId) WHERE endedAt IS NULL`                                       |
| A block ends after it starts; COMPLETED ⇔ completedAt                              | `CHECK time_block_order`, `CHECK completion_consistency`                                                                                   |
| A round has at most one block                                                      | `TimeBlock.interviewRoundId @unique`                                                                                                       |
| A retried attempt, activity or stage change is written once                        | `@@unique([userId, requestId])` on `DsaAttempt`, `LearningActivity`, `JobActivity`                                                         |
| A reminder is queued once                                                          | `NotificationLog.dedupeKey @unique`                                                                                                        |
| An imported roadmap item is keyed by its slug                                      | `RoadmapItem @@unique([roadmapId, slug])`                                                                                                  |
| Valid ranges                                                                       | `CHECK` on ratings, durations, revision stages, confidence vs independence, problem URLs                                                   |
| One weekly review per week                                                         | `WeeklyReview @@unique([userId, weekStart])`                                                                                               |
| A block has at most one target                                                     | `CHECK time_block_one_target` (interview round, problem or lesson)                                                                         |
| A week goal is for a Monday's week, names at most one problem or item, once a week | `CHECK week_goal_monday`, `week_goal_one_link`, `week_goal_day_in_week`; `@@unique([userId, weekStart, dsaProblemId])` and `roadmapItemId` |
| Units of work and a question to Rumi are written once                              | `@@unique([userId, requestId])` on `WeekGoalEntry` and `AgentMessage`                                                                      |
| One bridge per day                                                                 | `StreakRepair @@unique([userId, day])`                                                                                                     |
| One mark per pattern and phase                                                     | `PatternCompletion @@id([userId, topicId, phase])` (WI-168)                                                                                |
| A roadmap is found by its key                                                      | `Roadmap @@unique([userId, key])`                                                                                                          |

Indexes follow the reads: a day's blocks by `(dailyPlanId, plannedStart)` (WI-140), revisions due by `(userId, nextRevisionAt)`, the inbox by `(userId, readAt, scheduledFor)`, history by `(…, occurredAt)` and `(…, attemptedAt)`, sessions by `(userId, startedAt)`.

### Historical records and consistency

- `DsaAttempt`, `LearningActivity`, `JobActivity`, stage history, `WeekGoalEntry` and `StreakRepair` are append-only; corrections are new rows. A week goal's fulfilment (`completedAt`) is recorded when it happens and never recomputed.
- A carried week goal is a new row pointing at the old one (`carriedFromId`); the old row keeps its record.
- Columns that nothing reads since Version 2 stay until a migration removes them (`User.weeklyTarget`, `User.rumiReminders`, `NotificationPreference.timezone`, the study-nudge switches on `StudyNudgeSetting`, and `NoticedAnswer`, whose feature WI-163 deleted); the export keeps them.
- `TimeBlock` keeps its own copy of the routine's title and times (a snapshot); editing a dated block never touches its routine, and a routine edit reaches future days only through a previewed choice.
- A deleted block is cancelled with the reason `Deleted`, not removed, so the calendar sync can remove its Google event and Undo can bring it back.
- Every multi-row write runs in one transaction behind the owner lock. The calendar sync uses a lease on its connection row instead, because it calls Google between statements.
- Migrations are SQL files, never edited after they ship; CI checks drift with `prisma migrate diff --exit-code` and runs an upgrade test.

### Time

Instants (`plannedStart`, `startedAt`, `scheduledFor`, `sentAt`) are `timestamptz`; days (`DailyPlan.date`, `occurrenceDate`, revision and review dates) are `DATE`. Every connection is pinned to `TimeZone=UTC` and startup refuses otherwise. Local times become instants through `localInstant` (refuses a time that does not exist on a spring-forward day, for times typed for one day) and `repeatedInstant` (for thresholds such as a reminder's time or a day's midnight: a time in the gap is reached when the clock jumps; WI-145). A routine whose time falls in the gap is left out of that one day, never shifted (ADR-003). A legacy audit and a guarded one-time repair exist for data written before WI-005.1.

## 5. Data flows

### Level 0

<!-- diagram: dfd-level0 -->

```mermaid
flowchart TB
  owner(["Owner"])
  subgraph tb1["Trust boundary: Silsila server (Render)"]
    P0(("0 · Silsila<br/>plan, record, close the week"))
  end
  D[("Supabase PostgreSQL")]
  G(["Google OIDC + Calendar"])
  O(["OpenRouter (ZDR)"])
  PS(["Push services"])
  C(["Schedulers"])
  owner -- "goals, records, notes, reflections, job details, questions" --> P0
  P0 -- "pages, answers, undo" --> owner
  P0 <-- "all owner data, encrypted calendar refresh token" --> D
  P0 <-- "ID token / dated goals as events" --> G
  P0 -- "question + reads (never notes, reflections, compensation, contacts)" --> O
  O -- "answer, tool calls" --> P0
  P0 -- "encrypted generic notification" --> PS
  C -- "Bearer secret: run reminders, sync" --> P0
```

<!-- /diagram -->

### Level 1

<!-- diagram: dfd-level1 -->

```mermaid
flowchart TB
  owner(["Owner (browser)"])
  subgraph edge["Trust boundary 1: public internet → proxy.ts"]
    P1(("1 · Gate<br/>session cookie → owner id,<br/>CSP nonce, rate limit, cron bearer"))
  end
  subgraph app["Trust boundary 2: server code, owner-scoped"]
    P2(("2 · Goals and records<br/>routines → days → goals → sessions,<br/>the week's goals, the streak"))
    P3(("3 · Practice and roadmap<br/>attempts, ladders, items, marks"))
    P4(("4 · Jobs<br/>applications, rounds, prep"))
    P5(("5 · Close<br/>the day, the week, reviews"))
    P6(("6 · Rumi<br/>reads, writes with receipts, cards"))
    P7(("7 · Deliver<br/>reminders, inbox, push"))
    P8(("8 · Calendar sync<br/>lease, push, pull, conflicts"))
  end
  DS1[("Plans, goals, sessions, week goals, bridges")]
  DS2[("Problems, attempts, marks, roadmap")]
  DS3[("Applications, rounds, activities")]
  DS4[("Reviews, check-ins, notes")]
  DS5[("Rumi messages, memory, AI usage")]
  DS6[("Notification log, push subscriptions")]
  DS7[("Calendar connection (token AES-256-GCM)")]
  OR(["OpenRouter"])
  GC(["Google Calendar"])
  PS(["Push services"])
  owner --> P1
  P1 --> P2 & P3 & P4 & P5 & P6
  P2 <--> DS1
  P3 <--> DS2
  P4 <--> DS3
  P5 <--> DS4
  P5 <--> DS1
  P6 <--> DS5
  P6 -. "reads and in-lock writes through the same services" .-> DS1 & DS2 & DS3
  P6 <--> OR
  P7 -. "reads the day's goals by code" .-> DS1
  P7 <--> DS6
  P7 --> PS
  P8 <--> DS1
  P8 <--> DS7
  P8 <--> GC
```

<!-- /diagram -->

**Trust boundaries.** (1) The public internet to `proxy.ts`: everything is untrusted until a session cookie's hash matches a live `Session`, or a cron request carries the bearer secret, or a webhook matches its channel id and token hash. (2) Server code to the database: every query is scoped by the owner id from the session. (3) The server to third parties: Google gets only the dedicated calendar's events; OpenRouter gets the question and owner-scoped reads stripped of private fields; push services get an encrypted payload with generic text (the owner's own reminder carries the words the owner gave it).

**Sensitive flows.** Calendar refresh tokens are encrypted with AES-256-GCM before they are stored. Session tokens are stored only as SHA-256 hashes. Notes, reflections, compensation and contacts never reach the model; job-description text reaches it only for a prep document, and only when the owner ticks it. None of them reaches the logs. Backups leave the database only as age-encrypted artifacts.

## 6. User flows

### Sign-in

<!-- diagram: flow-auth -->

```mermaid
flowchart TB
  A["Any private page"] -->|no session| B["/login?next=…"]
  B --> C["Continue with Google"]
  C --> D{"Verified email is OWNER_EMAIL<br/>and no other owner exists?"}
  D -->|yes| E["Session row + 30-day cookie"] --> F["Back to next (same-origin only)"]
  D -->|no| G["/login with a plain error"]
  F --> H["Settings → Sessions: sign out other devices"]
  F --> I["Sign out: session revoked, cookie cleared"]
```

<!-- /diagram -->

### Home

<!-- diagram: flow-today -->

```mermaid
flowchart TB
  H["Home (/today): greeting, one quotation; the header's streak and bell"] --> L{"The top: one state"}
  L -->|session running or goal on or next| R["Launcher: Start, Pause, Done → Focus"]
  L -->|a timed goal passed, nothing recorded| P["Passed: Done, Start a shorter session, Move"]
  L -->|today's goal with no time| G["Goal: Start, Move, Done"]
  L -->|nothing planned| E["Empty: Add a goal, Choose from this week, Plan with Rumi; let go of a quiet yesterday"]
  L -->|everything answered| D["Done: the day's acknowledgement"]
  H --> U["Today's goals without a time, job steps due, your own reminders"]
  H --> S["See my day: Done and Left"]
  H --> O["Did something else: log time already done"]
  H --> C["Close the day (from 21:00, never before 17:00): Done, Let go or moved"]
  H --> B["Bell: notifications · To do"]
```

<!-- /diagram -->

### Goal (the week)

<!-- diagram: flow-plan -->

```mermaid
flowchart TB
  P["Goal (/calendar): the Target as one line, the week as one list"] --> A["Add a goal: a title, a day, a time if any"]
  P --> BD["Board: Today, later days, Any day, Done"]
  BD --> R["A goal: Done or +1 done · ⋯ Move to, Set a time, Start now, Remove (Undo)"]
  P --> LW["Last week: Carry or Drop"]
  P --> SG["Suggestions: the next items of the roadmaps"]
  P --> RT["Routines: add, edit (preview of future days), delete"]
  RT -->|edit| PV{"Apply to planned days?"}
  PV -->|preview accepted| AP["Future occurrences change; past and edited stay"]
  P --> PN["Next week: Prepare next week · Draft with Rumi"]
```

<!-- /diagram -->

### Roadmap

<!-- diagram: flow-roadmap -->

```mermaid
flowchart TB
  O["/roadmap: Current study, Find an item, Due list, roadmaps as sections"] --> R["/roadmap/[id]: one part, Part 01 of 10"]
  R --> I["Item row: Start, Mark done, Copy prompt, ⋯"]
  I -->|linked to a Practice problem| PR["Status follows Practice; Done refused here"]
  I --> AR["⋯ Ask Rumi: Quiz me, Read it to me, Explain it"]
  I --> AW["⋯ Add to this week, Asked in an interview, Edit, Remove (Undo)"]
  R --> RV["⋯ Revise items after Done (the owner's switch)"]
  RV --> LD["Ladder +3, +7, +14 days; the owner sets each step"]
  O --> DQ["Due list: Quiz me"]
  O --> RD["Add a ready roadmap"]
```

<!-- /diagram -->

### Practice

<!-- diagram: flow-practice -->

```mermaid
flowchart TB
  L["Practice (/dsa): Current study, three phases, patterns"] --> PT["A pattern in a phase: Start · Mark done (per phase)"]
  L --> P["/dsa/[id]: a problem"]
  P --> S["Start → Focus → How did it go? (one press is the attempt)"]
  P --> W["What I learned"]
  S --> LD["Ladder +3, +7, +14 days from the first attempt"]
  LD --> T["Revision table: the owner sets each step Done or Not done"]
  L --> LS["/dsa/learn/[id]: a lesson"]
  L --> D["/dsa/drill: pattern quiz (by address)"]
```

<!-- /diagram -->

### Jobs

<!-- diagram: flow-jobs -->

```mermaid
flowchart TB
  J["Jobs: Your move · Waiting on them · search"] --> AD["Add application (duplicate warning)"]
  J --> AP["/jobs/[id]: the one next step"]
  AP --> ST["Stage menu: five stages on screen (history kept; Undo)"]
  AP --> RD["Add round → its goal on the plan"]
  RD --> HG["How did it go? Through / Waiting / Not through: result, stage and next step (Undo)"]
  RD --> CX["It was cancelled / No-show (Undo)"]
  AP --> FU["Next step and its date → Home and Goal rows, reminders; Done (Undo)"]
  AP --> PD["Prepare: prep doc (/jobs/[id]/prep/[docId]), sources, questions"]
  PD --> MK["Mock (/…/mock): answer, feedback"]
  AP --> DB["Debrief after the latest round"]
  J --> FN["Funnel on Progress"]
```

<!-- /diagram -->

### Close the week

<!-- diagram: flow-review -->

```mermaid
flowchart TB
  P["Progress: the streak, this week's one number"] --> C{"Close the week<br/>(from Sunday 17:00, or Monday while last week is open)"}
  C --> CD["Each open goal: Carry or Drop"]
  CD --> Q["Two questions"]
  Q --> N["Next week's goals"]
  N --> X["Close the week"]
  X --> R["/review: reads one closed week"]
  P --> E["Earlier weeks, the bests, the season"]
  E --> LB["/review/look-back: months of records (by address)"]
```

<!-- /diagram -->

### Settings

<!-- diagram: flow-settings -->

```mermaid
flowchart TB
  S["Settings: rows of one recipe"] --> RM["Reminders: Today, This device, Plan, Goal, Wrap, Revision, Yours, Quiet hours, Job follow-up, Interview"]
  S --> RU["Rumi: Ask before changing anything, how Rumi speaks, Rumi knows, Talk to Rumi, round button, monthly AI limit, Quiz me"]
  S --> AR["Areas: Practice, Jobs"]
  S --> LK["Look: theme, text size, quotation on Home, keyboard shortcuts"]
  S --> GC["Google Calendar: connect, sync now, what to sync, conflicts"]
  S --> YO["You: name, timezone (preview, then confirm), devices, sign out"]
  S --> DA["Data: download my data; a row when a job needs attention"]
```

<!-- /diagram -->

### Rumi

<!-- diagram: flow-rumi -->

```mermaid
flowchart TB
  E["Entry: round button, ⌘/, the menu, ⌘K, an item's ⋯, Goal's draft"] --> D["Drawer or /rumi (History)"]
  D --> Q["Type or Talk (voice after consent) · Stop"]
  Q --> R["Reads shown as they run"]
  R --> A{"Answer"}
  A -->|write, Ask first off| W["Done at once through the page's service: add, start, finish, log, move a goal; note; rest day; reminder · receipt with Undo"]
  A -->|card, or Ask first on| C["Card naming what it acts on · Apply or Dismiss · receipt with Undo"]
  A -->|plan| P["Plan card for a day · Add the goals"]
  A -->|study| S["Explains like a study partner; saved answers reused"]
  Q --> M["Rumi knows: lines kept from the owner's own words, removable in Settings"]
```

<!-- /diagram -->

## 7. Sequences

### Sign-in and sessions

<!-- diagram: seq-auth -->

```mermaid
sequenceDiagram
  autonumber
  actor O as Owner
  participant L as /login (signInAction)
  participant G as Google OIDC
  participant CB as /api/auth/callback
  participant DB as PostgreSQL
  O->>L: Continue with Google
  L->>L: rate limit 20/min per IP · make state, nonce, PKCE verifier
  L->>O: Set encrypted login cookie (AES-256-GCM, path /api/auth, 10 min), redirect
  O->>G: authorize (openid email, S256 challenge)
  G->>CB: code + state
  CB->>CB: decrypt cookie, check state and expiry
  CB->>G: exchange code + verifier
  G-->>CB: ID token
  CB->>CB: verify signature, nonce, audience, verified email == OWNER_EMAIL
  CB->>DB: refuse if another owner exists · upsert User · insert Session(token SHA-256)
  CB->>O: httpOnly SameSite=Lax Secure cookie (30 days), redirect to next
  Note over O,DB: Every later request: proxy.ts resolves the cookie hash to a live Session (cached 60 s)
```

<!-- /diagram -->

### Planning and starting a goal

<!-- diagram: seq-block -->

```mermaid
sequenceDiagram
  autonumber
  actor O as Owner
  participant T as Home / Goal page
  participant S as schedule service
  participant Q as quicklog (goals)
  participant E as execution service
  participant DB as PostgreSQL
  O->>T: open Home
  T->>S: generateThroughSunday(today)
  S->>DB: count generated days (usually all done: one read)
  alt days missing
    S->>DB: lock owner row · per day upsert TimeBlock per routine<br/>unique(routineKey, occurrenceDate)
  end
  T-->>O: one state at the top, today's goals, the week
  O->>Q: Start on a goal (Server Action)
  Q->>DB: lock owner · running session, else today's occurrence, else the goal on now, else a new one
  Q->>E: executeIn · insert ActualSession(endedAt null)<br/>partial unique: one running per owner
  O->>E: Pause / Resume / Done in Focus
  E->>DB: end session · goal COMPLETED · the week goal's fulfilment recorded (planned and actual stay separate rows)
  E-->>O: runAction: message + sealed Undo · snapshots dropped · pages revalidated
```

<!-- /diagram -->

### Starting a problem and recording the attempt

<!-- diagram: seq-practice -->

```mermaid
sequenceDiagram
  autonumber
  actor O as Owner
  participant P as /dsa/[id]
  participant A as quicklog and dsa actions
  participant S as dsa service
  participant DB as PostgreSQL
  O->>P: Start (StartTarget)
  P->>A: startTarget: the goal on now takes the problem, or a new one · session starts · Focus
  O->>P: Complete in Focus → How did it go? (three answers)
  P->>A: quickAttempt(requestId) with the session's minutes
  A->>S: recordAttemptIn
  S->>DB: lock owner · append DsaAttempt (idempotent on requestId)
  S->>DB: confidence · the first attempt starts the ladder (+3, +7, +14 days)
  S->>DB: the week goal that names the problem is fulfilled (fulfilFromAttemptIn)
  S-->>O: message · roadmap items linked to the problem follow Practice
  O->>P: Revision table: a step Done or Not done
  P->>S: setRevisionStep under the lock (records no attempt)
```

<!-- /diagram -->

### An interview round and its result

<!-- diagram: seq-jobs -->

```mermaid
sequenceDiagram
  autonumber
  actor O as Owner
  participant J as /jobs/[id]
  participant S as jobs services
  participant DB as PostgreSQL
  O->>J: Add interview round (date, time, zone, "on my plan" ticked)
  J->>S: scheduleRound
  S->>DB: lock owner · insert InterviewRound · JobActivity (append-only)
  opt on my plan
    J->>S: addInterviewToSchedule
    S->>DB: one TimeBlock for the round on that day (unique interviewRoundId)
  end
  O->>J: How did it go? Through / Waiting / Not through
  J->>S: answerRound(requestId)
  S->>DB: round result · JobActivity INTERVIEW_RESULT · stage and next step in one transaction
  S->>DB: settle the linked goal (refused while a session runs on it)
  S-->>O: message + sealed Undo (restore-answer) · calendar syncs soon
  O->>J: It was cancelled / No-show
  J->>S: recordRoundResult
  S-->>O: message + sealed Undo (restore-round-status: Scheduled and the goal's state, once)
```

<!-- /diagram -->

### Google Calendar sync

<!-- diagram: seq-calendar -->

```mermaid
sequenceDiagram
  autonumber
  participant C as Scheduler (Bearer)
  participant R as /api/calendar/sync
  participant S as calendar sync
  participant DB as PostgreSQL
  participant G as Google Calendar
  C->>R: POST every 5–15 min
  R->>S: syncCalendar(owner) per connection
  S->>DB: take the lease on CalendarConnection (busy → skip)
  S->>S: decrypt refresh token (AES-256-GCM), refresh access token (10 s timeout)
  S->>DB: generate today → Sunday (+ next week if prepared)
  S->>G: push pending blocks: insert / patch (etag) / delete Deleted blocks
  S->>G: pull changes with syncToken (410 → full sync)
  G-->>S: events with Silsila private properties only
  S->>DB: apply time edits to that dated TimeBlock only · record conflicts
  S->>DB: release lease, store syncToken, summary counts
  R->>DB: JobRun calendar-sync: success, or failure when every connection failed
  Note over G,R: Webhook /api/calendar/webhook: channel id + token hash verified, then the same sync runs after the response
```

<!-- /diagram -->

### Reminders and push

<!-- diagram: seq-notifications -->

```mermaid
sequenceDiagram
  autonumber
  participant C as Scheduler (every minute)
  participant R as /api/notifications/process
  participant N as processNotifications
  participant P as deliverPending
  participant DB as PostgreSQL
  participant W as Push services
  C->>R: POST (Bearer CRON_SECRET)
  R->>N: per owner, under the owner lock
  N->>DB: read today's goals, the streak, the week, the switches, quiet hours
  N->>DB: Rumi's reminders (plan, soon, late, wrap) from fixed templates · Revision and Jobs' rows while their area is on<br/>NotificationLog, unique dedupeKey · in quiet hours inAppOnly
  R->>R: writeRumiLines (finds no pending line since WI-163)
  R->>P: deliver up to 100 pushes
  P->>DB: each owner's quiet hours again: only REMINDER rows pass at night
  P->>W: encrypted payload, generic lock-screen text (the owner's own words for REMINDER)
  W-->>P: 201 / 404-410 gone / 429-5xx retry (max 3 attempts)
  R->>R: daily jobs, each on its own: provider check, memory prune, learned times, retention
  R->>DB: JobRun notifications (counts only)
```

<!-- /diagram -->

### Closing the week

<!-- diagram: seq-review -->

```mermaid
sequenceDiagram
  autonumber
  actor O as Owner
  participant V as /progress
  participant S as week and review services
  participant DB as PostgreSQL
  O->>V: open Progress (Sunday from 17:00, or Monday while last week is open)
  V->>S: progressPage: closeWeekState, weekOutcomes, reviewOf
  S-->>O: Close the week card: the open goals
  O->>S: Carry or Drop each (settleAction)
  S->>DB: lock owner · Carry makes next week's row (carriedFromId) · Drop settles · an opposite second answer is refused
  O->>S: two questions, next week's goals (GoalAddBar)
  O->>S: Close the week (closeWeekAction → saveReview)
  S->>DB: WeeklyReview completed for that week
  S-->>O: message · /review reads the closed week
```

<!-- /diagram -->

### Asking Rumi

<!-- diagram: seq-rumi -->

```mermaid
sequenceDiagram
  autonumber
  actor O as Owner
  participant D as Rumi drawer or /rumi (client)
  participant R as POST /api/rumi/ask
  participant A as agent service
  participant AI as ai engine (ledger)
  participant M as OpenRouter
  participant DB as PostgreSQL
  O->>D: question (typed or Talk)
  D->>R: JSON {conversationId, text, requestId, voice, page}
  R->>R: same-origin check, owner(), Zod, 4,000 chars max
  R->>A: askRumi (stream lines as they happen)
  A->>DB: lock owner · rate (60 an hour, 300 a day, counting answering marks) · store the question once per requestId
  A->>DB: history window, memory lines, page record as data
  loop at most MAX_ROUNDS, until Stop
    A->>AI: reserve cost under the owner lock (monthly limit if the owner set one)
    AI->>M: chat + tools from the registry (pinned provider, zdr, cached prefix, stream clocks)
    M-->>AI: text or tool calls
    AI->>DB: settle AiUsage (tokens, micros)
    alt read tool
      A->>DB: owner-scoped read · ids remembered
      A-->>D: {"read":"get_goals"}
    else write, Ask first off
      A->>DB: lock owner · the page's in-lock service · receipt with Undo
      A-->>D: {"write":"add_goal"}
    else card, or Ask first on
      A->>A: card stored on the answer · the owner presses Apply later
    end
  end
  A->>DB: store the answer (cut if cut) with receipts, cards, seen ids
  A-->>D: {"done": answer} then {"kept": memories}
  Note over A,DB: A failure after a change still stores the change with its receipt and Undo
```

<!-- /diagram -->

## 8. Deployment

<!-- diagram: deployment -->

```mermaid
flowchart TB
  user(["Owner's browsers<br/>Chrome, Safari, Home Screen app"])
  dns["usesilsila.me<br/>HTTPS, HSTS"]
  subgraph renderbox["Render (Ohio) · free web service"]
    container["Docker image from this repo<br/>next start · Node 24<br/>health check /api/health"]
  end
  subgraph supa["Supabase (Canada Central) · free"]
    pg[("PostgreSQL 17<br/>session pooler, TLS no-verify")]
  end
  gh["GitHub Actions<br/>Quality (CI) → Render deploys main<br/>daily encrypted backup · weekly WebKit<br/>scheduler every 15 min · uptime hourly"]
  cronorg["cron-job.org<br/>reminders every minute<br/>calendar sync every 5–15 min"]
  better["Better Stack<br/>keyword monitor on /api/health"]
  google["Google OIDC + Calendar"]
  orouter["OpenRouter → Vertex (ZDR)"]
  user --> dns --> container
  container --> pg
  container --> google
  container --> orouter
  cronorg --> container
  gh --> container
  gh -. "pg_dump → age-encrypted artifact" .-> pg
  better --> container
```

<!-- /diagram -->

| Concern          | How it works                                                                                                                                                  | Verified from                                                        |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Runtime          | Render free web service, Docker image from this repository, Ohio, `next start`; deploys `main` only after the Quality workflow passes                         | `Dockerfile`, `docs/engineering/deployment.md`, ADR-014              |
| Database         | Supabase free PostgreSQL 17, Canada Central, session pooler, TLS with `DATABASE_SSL=no-verify`                                                                | `.env.example`, deployment guide                                     |
| Domain and HTTPS | `usesilsila.me`; HSTS and a nonce CSP from `src/server/security.ts`                                                                                           | code; a public GET of `/privacy` on 2026-11-02                       |
| Configuration    | Environment variables validated at startup by `src/lib/env.ts`; production refuses to start with a missing or invalid value and never prints values           | code                                                                 |
| Scheduled work   | cron-job.org: `/api/notifications/process` every minute, `/api/calendar/sync` every 5–15 minutes; a GitHub Actions caller every 15 minutes as a second caller | `docs/engineering/operations.md`, `.github/workflows/scheduler.yml`  |
| Health           | `/api/health`: database, session time zone, schema version, jobs fresh or stale; Render's health check and Better Stack read it                               | code; dashboards are outside the repository                          |
| Backups          | Daily GitHub Actions dump, restore-checked, encrypted with age to the owner's public key; the owner's monthly recovery drill (`scripts/restore-drill.sh`)     | `.github/workflows/backup.yml`, `docs/engineering/backup-restore.md` |
| Migrations       | Applied from the workstation to Supabase before the merge, after a verified backup                                                                            | operations runbook                                                   |

The Render and Supabase dashboards, cron-job.org and Better Stack are configured outside the repository; their settings above come from the runbooks, not from inspection of those dashboards.

## 9. Security architecture

- **Authentication.** Google OIDC with PKCE (S256), state and nonce in an AES-256-GCM encrypted, path-scoped, 10-minute cookie, deleted with the same path (WI-166); `openid email` scope only; the verified email must equal `OWNER_EMAIL`; a database with another owner refuses sign-in; error codes are looked up with `Object.hasOwn`, so a name such as `constructor` falls back to the generic words.
- **Sessions.** A random token in an httpOnly, SameSite=Lax, Secure (over HTTPS) cookie for 30 days; only its SHA-256 hash is stored; sign-out revokes the row; Settings signs out other devices; resolved sessions are cached for 60 seconds.
- **Authorisation.** One owner: every page, action and private API calls `owner()`, and every query filters by that id. Owner-scoping tests run per area (`*-security.test.ts`), including Rumi's tools, cards and undo payloads.
- **Request protection.** `proxy.ts` gates private routes (redirect to `/login`, 401 for APIs) and answers 404 to an address containing `%00`; pages read address ids through `addressId` and search text through `withoutNul`, and `failure()` answers PostgreSQL's NUL-byte error in words (WI-166); Server Actions keep Next's same-origin check; the Rumi stream checks `Origin` against `Host`; a nonce-based CSP with `strict-dynamic`; HSTS; rate limits on sign-in, the callback, the webhook and the health check.
- **Undo.** Every Undo the server hands out is sealed (`src/server/undo-seal.ts`, WI-167): an HMAC over the kind, the payload, an expiry and a nonce, with a key held only in the process; it runs once within fifteen minutes. The kinds that create a record must be sealed; the removing kinds may still come unsealed, and every kind is still checked against its schema and the owner.
- **Rumi.** One registry declares every tool (ADR-042); a tool may name only a record a read in the conversation returned; at most two changes an answer and sixty a day; 60 answers an hour and 300 a day, counting a question still answering; with "Ask before changing anything" on, every change waits on a card.
- **Integrations.** Calendar refresh tokens encrypted with AES-256-GCM (`CALENDAR_TOKEN_ENCRYPTION_KEY`, 16-byte tag enforced); only the app-created calendar is read or written; the webhook checks channel id and a token hash; push subscriptions must point at a known browser push service; the AI provider is pinned and its zero-retention listing is checked daily; roadmap links and prep sources are http(s) only (WI-167, WI-168).
- **Secrets.** Environment only, validated without printing; nothing `NEXT_PUBLIC_`; cron endpoints need `Authorization: Bearer $CRON_SECRET`; backups encrypted to a public key so the repository holds no private key.
- **Logs.** A fixed vocabulary (`docs/engineering/security.md`): error classes, codes, counts and short references, never tokens, personal text or contacts.

## 10. Reliability and operations

- **Idempotency.** Unique keys make generation, attempts, activities, stage changes and reminders safe to retry; both cron endpoints are safe to call twice or concurrently.
- **Concurrency.** The owner row lock serialises an owner's writes; the calendar uses a lease; the one-running-session index stops two sessions even under a race.
- **Partial failure.** A Rumi answer that fails after a change still stores the change with its receipt and Undo (WI-145, WI-162); a cut answer is stored and shown as cut. Each daily job beside the reminders runs on its own (WI-145). Push failures never remove inbox rows. A follow-up after a committed action (a calendar sync) never turns the action into a failure.
- **Timeouts.** The pool cancels a statement after 15 seconds; each Google request attempt times out after 10 seconds; a model call times out after 20 seconds, and a streamed answer has three clocks (20 s to the first chunk, 10 s idle, 90 s in all).
- **Module state.** The build bundles some modules more than once (an action's layer and a page's), so state that must be one per process lives on `globalThis`: Rumi's Stop registry and the Undo seal's key and used list (WI-167).
- **Quiet hours.** Every reminder the job makes in the owner's quiet hours is in-app only, and delivery checks the quiet hours again, so only the owner's own reminder rings at night (WI-166).
- **Missing records.** There is no root `loading.tsx`, so `notFound()` runs before the stream starts and a missing record answers 404 (WI-168).
- **Detection.** `/api/health` reports `jobs: ok | stale` from `JobRun` freshness and `schema: current | migration-pending` against `LATEST_MIGRATION` (`20261212000000_practice_phase_marks`), and answers 503 when the database, the UTC check or the migration fails, so Render refuses a deploy whose migration was not applied; a calendar run where every connection failed counts as a failure, so it turns stale (WI-145). Server errors are logged with the reference the error page shows. A merge is live only on Render's `success` for its commit.
- **Recovery.** Daily encrypted backups with a restore check; the owner's monthly drill (`scripts/restore-drill.sh`), first run on 2026-11-02: 3 s to a verified restore; up to a day of writes can be lost (Supabase Free keeps no provider backups).

## 11. Performance

- Every statement is a cross-region round trip (Ohio to Canada Central), so pages are designed by statement count: `currentSession` is request-cached, read-only snapshots go through a three-minute in-process cache (`src/server/memo.ts`) dropped by every write, the bell streams behind its own Suspense boundary, and pages read narrow selects (a roadmap part reads its own section, an item form's links load when it opens); links prefetch only on intent.
- Generation is skipped with one count query when the week is already planned.
- The model's system prompt and tools are sent as cached blocks (WI-143).
- Zod is kept out of client bundles except on a short fixed list of page forms (Grill Me, Listen, the prep panel); the shell and `/privacy` ship without it.
- Rumi's tools are sent in a fixed order so the cached prefix stays the same bytes between releases; a read is capped at 4,000 characters; a saved study answer is reused with no model call (WI-162).

## 12. Decisions and trade-offs

| Decision                                | Chosen                                                                                                                               | Alternatives                                             | Why                                                               |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------- | ----------------------------------------------------------------- |
| Shape (ADR-001)                         | Modular monolith on PostgreSQL                                                                                                       | Services, a BaaS                                         | One owner, one transaction boundary, simplest operations          |
| Planned vs actual (ADR-002)             | Separate templates, dated snapshots and sessions                                                                                     | One "task" with a done flag                              | The gap between plan and record is the product                    |
| Time (ADR-003, ADR-009)                 | DATE labels, UTC instants, UTC sessions                                                                                              | Store local times, or everything as timestamps           | DST and day boundaries stay correct; a legacy repair existed once |
| Concurrency (ADR-004)                   | Owner row lock + unique keys                                                                                                         | Optimistic retries, a queue                              | Few writers, so serialising is cheap and simple                   |
| Access (ADR-005, ADR-012)               | Google OIDC, one allowlisted owner, server sessions                                                                                  | Passwords, JWT sessions                                  | No password storage; revocable sessions                           |
| Calendar (ADR-010)                      | Only an app-created calendar, dated blocks only                                                                                      | Two-way sync with the main calendar                      | Never touch the owner's other events                              |
| Cache (ADR-017)                         | Three-minute in-process snapshots dropped on writes                                                                                  | Redis, no cache                                          | Free tier, one instance, round trips dominate                     |
| Hosting (ADR-013, ADR-014)              | Docker on Render + Supabase free                                                                                                     | Heroku (credit pending), a VPS                           | Zero cost, portable image                                         |
| AI (ADR-021, ADR-022, ADR-024, ADR-030) | One pinned model with zero data retention; reads first, small writes with Undo, bigger ones as cards; a monthly limit the owner sets | Free models that may train on prompts, autonomous writes | Privacy and reversibility over autonomy                           |
| Styling (WI-137, 2026-12-06, WI-168)    | Tailwind on Silsila's tokens for every page, shared looks under `look:`, one type scale                                              | A big rewrite at once                                    | Pages moved when touched; `app.css` deleted once all had moved    |
| Streak (ADR-035)                        | Counted from the records on all seven days; only a bridge is stored                                                                  | A stored counter, a score                                | One rule, no drift, nothing to repair                             |
| One shape (ADR-036, ADR-039)            | A Target, this week's goals (one table) and today's goals; the week closed on Progress with one number                               | Separate priorities, plan and review records             | One goal is never kept twice                                      |
| Areas (ADR-037)                         | Practice and Jobs as switches that hide, never delete                                                                                | Separate apps, deleting data                             | Any person's shape; the export stays complete                     |
| The owner's ladder (ADR-038, ADR-040)   | Revision steps at +3, +7, +14 days that only the owner marks; per roadmap, a switch                                                  | Automatic "missed" settlement                            | The owner decides what was revised                                |
| Rumi (ADR-042)                          | One tool registry, changes through the pages' own in-lock services, a receipt with Undo, an eval on the real model before a merge    | Tools listed in several places, a second writer          | One place to read what Rumi can do; no second path to the data    |
| Settings (ADR-043)                      | Rows of one recipe and one switch                                                                                                    | Panels and a summary line                                | The page says what is true                                        |

## 13. Interview preparation

### 30-second introduction

Silsila is a full-stack app I built and run in production at usesilsila.me. It is a personal execution system: a Target, this week's goals and today's goals; it turns weekly routines into dated goals, records what actually happened, counts a streak from those records, runs DSA practice on a revision ladder the owner sets, tracks job applications and interview rounds, and closes each week with one number. It is Next.js 16 with React Server Components and Server Actions on PostgreSQL through Prisma, deployed as a Docker image on Render with Supabase, with Google sign-in, Google Calendar sync, Web Push reminders, and an AI assistant that reads my records, makes changes through the same services as the buttons, and cannot see private fields.

### 2-minute architecture explanation

It is a modular monolith: one container and one database. Every request goes through a proxy that resolves the session from a hashed token, sets a CSP nonce, and rate-limits public endpoints. Pages are Server Components that read through feature loaders; forms are Server Actions that run through one action runner, which resolves the owner, validates with Zod, writes inside a transaction that locks the owner's row, then invalidates a small in-process cache and returns an Undo the server has sealed. The core domain separates templates, dated plans, planned blocks and actual sessions, so planned and actual time never overwrite each other. Days are SQL DATEs and instants are UTC timestamps, and every database session is pinned to UTC. Scheduled work is two idempotent HTTP endpoints called by external schedulers: one builds the reminder inbox and delivers push, the other syncs a dedicated Google calendar with a lease. The assistant calls a pinned model with zero data retention; its tools are declared once in a registry: owner-scoped reads, changes made at once through the pages' own services with a receipt and Undo, and cards for bigger changes the owner applies.

### 5–10-minute technical walkthrough

1. **The problem and the core model** (1 min). Routine → DailyPlan → TimeBlock → ActualSession. Generation is idempotent on `(routineKey, occurrenceDate)` and fills today to Sunday when Home or Goal is viewed; next week is prepared on purpose. Above it, this week's goals are one table, and the streak is counted from the records, never stored.
2. **Request path** (1 min). `proxy.ts` → Server Component → `page-data.ts` loader → services; Server Actions through `runAction` (owner, Zod, `locked()`, error classes, references, revalidation).
3. **Data integrity** (2 min). The owner lock, unique keys for retries, the partial unique index for one running session, CHECK constraints, append-only history, Undo payloads validated per kind and owner and sealed by the server, a finished goal as a fixed fact.
4. **Time** (1 min). DATE vs `timestamptz`, the UTC session pin, DST: a typed time that does not exist is refused, a routine in the gap is left out of that one day, and a reminder in the gap is due when the clock jumps.
5. **Integrations** (2 min). Google OIDC with PKCE; Calendar sync with a lease, etags, a sync token, conflicts recorded and only the dedicated calendar touched; Web Push as a channel over a durable inbox; the AI engine with a ledger, a pinned zero-retention provider checked daily, and a monthly limit the owner sets.
6. **Rumi** (1 min). One registry of 35 tools, a tool loop with a round cap, reads streamed as NDJSON, changes only on ids the conversation has read, two change classes (at once with a receipt and Undo, or a card), one run per request id, Stop, memory kept only from the owner's own words, and an eval on the real model before a merge.
7. **Operations and testing** (1 min). CI gate (lint, types, unit and database tests, build, e2e with axe, docs links), daily encrypted backups, health with job freshness, owner-scoping tests and a boundaries test that keeps the architecture honest.

### Key engineering challenges

- **DST and day boundaries.** Solved with DATE labels, UTC sessions and two explicit conversions; tests cover both transitions.
- **Idempotent scheduling without a queue.** Unique dedupe keys and the owner lock make every cron run safe to repeat.
- **Two-way calendar sync without touching other events.** A dedicated calendar, private properties on events, a lease and etags.
- **An assistant that can change data safely.** Owner-scoped tools from one registry, a seen-id rule, change caps, the pages' own in-lock services, a receipt with Undo on every change, cards for anything bigger, and the change kept even if the model fails afterwards.
- **State that must be one per process.** The build bundled two modules twice, so Rumi's Stop and the Undo seal each had two copies; both now live on `globalThis` (WI-167).
- **A 404 that answered 200.** A root `loading.tsx` started the stream before `notFound()` ran; the loading screen now sits only in folders with no `[id]` page below them (WI-168).

### Likely follow-up questions

**Why a monolith and not microservices?** One owner and one database: a monolith gives one transaction boundary and no network between modules. Modularity is enforced in code instead (feature folders, a kernel, a boundaries test).

**How do you stop two sessions running at once?** A partial unique index on `ActualSession(userId) WHERE endedAt IS NULL`, so even a race loses at the database, plus the owner lock in the service.

**How do retries not duplicate data?** Each write that can be retried carries a request id or a natural key with a unique constraint (`requestId`, `dedupeKey`, `routineKey + occurrenceDate`).

**How do you handle time zones?** Days are DATE labels, instants are UTC, sessions are pinned to UTC, and the owner's zone converts between them at the edges. A spring-forward time typed for one day is refused; a routine in the gap is left out of that day, never shifted; a reminder in the gap is due when the clock jumps.

**What does the AI see?** Owner-scoped reads through the same services; never notes, reflections, compensation or contacts, and a job description only for a prep document the owner asked for with it ticked. The provider is pinned with zero data retention and checked daily; the owner sets the monthly limit.

**What happens if Google or the model is down?** Calendar errors are recorded on the connection with backoff; a run where all connections fail turns the job stale on the health check. Reminders never call the model. A model failure after a change keeps the change and its Undo; without a change the owner sees a plain message and Try again.

**How is it secured?** OIDC with PKCE, an allowlisted owner, hashed server sessions, nonce CSP, HSTS, rate limits, encrypted tokens, bearer-protected cron, sealed Undo, owner-scoping tests, a fixed log vocabulary. A four-agent audit on 2026-12-11 scored security 9 of 10; its findings were fixed in WI-166 to WI-168.

**How would it scale to many users?** Add tenancy to every query (already owner-scoped), move rate limits, the cache, the Undo seal's key and Rumi's Stop registry to shared storage, move scheduled work to a job runner, and put the app and database in one region.

**What would you change?** Put the app and database in one region, move off free tiers, add error tracking, and keep shrinking the remaining feature cycles.

### Known limitations to state honestly

Single owner; free-tier latency and limits; in-memory rate limits and Undo seal; browser-dependent voice; real-device checks (the owner's Android phone) are manual; columns nothing reads still wait for a migration; the logo artwork is provisional.

## Appendix: inventory (2026-12-12)

26 pages, 12 route handlers, 31 `'use server'` files with 140 exported functions, 106 client components, 36 feature folders, 46 models, 32 enums, 43 migrations (latest `20261212000000_practice_phase_marks`), 43 ADRs (ADR-001 to ADR-043), 514 TypeScript files and about 78,800 lines in `src/` (with CSS, without the generated Prisma client), 223 Vitest files with 1,402 tests at WI-168, 35 Playwright journeys run in Chromium, Firefox and WebKit.
