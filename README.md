<div align="center">

<img src="public/icons/icon-192.png" width="88" height="88" alt="Silsila" />

# Silsila

**Plan once. Show up daily.**

A personal execution system: one Target, this week's goals, today's goals, and one honest streak. With practice, a roadmap, a job search, Google Calendar and an assistant that acts with receipts and Undo.

[usesilsila.me](https://usesilsila.me) · [Architecture](docs/architecture/SILSILA-ARCHITECTURE.md) · [Decisions](docs/architecture/decisions.md) · [Changelog](CHANGELOG.md)

![Next.js 16](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs) ![React 19](https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white) ![TypeScript strict](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white) ![PostgreSQL 17](https://img.shields.io/badge/PostgreSQL-17-4169E1?logo=postgresql&logoColor=white) ![Prisma 7](https://img.shields.io/badge/Prisma-7-2D3748?logo=prisma) ![Tailwind 4](https://img.shields.io/badge/Tailwind-4-06B6D4?logo=tailwindcss&logoColor=white) ![Tests](https://img.shields.io/badge/tests-1%2C400%2B-347A5C) ![Journeys](https://img.shields.io/badge/e2e-Chromium%20%C2%B7%20Firefox%20%C2%B7%20WebKit-1E6B5B)

<img src="docs/assets/readme/home.png" alt="Home on a laptop: today's goals with the one that is next, this week's count, the Target" width="640" />&nbsp;&nbsp;<img src="docs/assets/readme/home-phone.png" alt="Home on a phone" width="196" />

</div>

## What it is

A plan written on Sunday rarely survives Wednesday. Plans live in one tool, practice in another, applications in a spreadsheet, and nothing says plainly what happened against what you meant to do.

Silsila keeps it in one shape:

```
Target  ─────────►  This week's goals  ─────────►  Today's goals  ─────────►  What happened
"Land a backend      up to seven, each a            each with a time or        sessions, attempts,
 role by Feb 5"      problem, a roadmap item         "any time", Start,         units logged; the
                     or your own words               Done, Move                 streak counts them
```

Planned time and actual time are separate records, so the gap is visible and nothing is counted twice. Silsila is single-owner by design: one person, one workspace, private.

## A tour

<table>
<tr>
<td width="50%" valign="top">
<strong>Home</strong><br />
The day as one card: the goal that is on or next with Start, Done and Move, the job steps due, and this week's count and the Target beside it.<br /><br />
<img src="docs/assets/readme/home.png" alt="Home" />
</td>
<td width="50%" valign="top">
<strong>Goal</strong><br />
The week as one list: Today, the later days, Any day, Done. One add box, routines that repeat, Carry or Drop when a week ends.<br /><br />
<img src="docs/assets/readme/goal.png" alt="Goal: the week by day" />
</td>
</tr>
<tr>
<td width="50%" valign="top">
<strong>Practice</strong><br />
A DSA curriculum in three phases with a Current study banner, a one-tap Start that times the session, "How did it go?", and a +3 / +7 / +14 day revision ladder you set.<br /><br />
<img src="docs/assets/readme/practice.png" alt="Practice: phases and patterns" />
</td>
<td width="50%" valign="top">
<strong>Progress</strong><br />
The week in one number ("4 of 6 goals · 5 of 7 days counted"), the streak by its rule, recorded time, and Close the week.<br /><br />
<img src="docs/assets/readme/progress.png" alt="Progress: close the week" />
</td>
</tr>
<tr>
<td width="50%" valign="top">
<strong>Roadmap</strong><br />
Study roadmaps as sections and parts; one row per item with Done when, Start, the prompt for your own AI tool, and revision when you switch it on.<br /><br />
<img src="docs/assets/readme/roadmap.png" alt="Roadmap" />
</td>
<td width="50%" valign="top">
<strong>Jobs</strong><br />
"Your move" and "Waiting on them"; interview rounds on the plan; a one-press "How did it go?"; prep documents with cited sources.<br /><br />
<img src="docs/assets/readme/jobs.png" alt="Jobs: your move and waiting on them" />
</td>
</tr>
</table>

**Rumi**, the assistant, is a drawer on every page (⌘/) and a page of its own. It reads your records through one tool registry, does the day's work through the same services the buttons call (add, start, finish, move, log, remind), and leaves a receipt with Undo under every change. Bigger changes come as cards you apply; "Ask before changing anything" makes every change a card. It speaks Hinglish if you ask it to, and it can be spoken to.

**Reminders** are few and fixed: Plan, Goal, Wrap, Revision, the job search's two, and your own one-off reminders. Quiet hours hold everything but your own in the bell. **Google Calendar** gets your dated goals in a calendar of its own; Silsila never touches anything else. **Practice** and **Jobs** are areas you can switch off; hidden, never deleted.

## How it is built

A modular monolith on Next.js 16 (App Router), one container, one PostgreSQL database.

```
Browser ── proxy.ts (session gate, nonce CSP, rate limits, cron bearer, 404 for a NUL)
              │
   Server Components → feature loaders (page-data.ts)       no db() in a .tsx file
   Server Actions → runAction: owner(), Zod, owner lock, sealed single-use Undo
   Route handlers → /api/rumi/ask (streaming), cron, webhook, export, health
              │
   src/features/<feature>/  domain.ts (pure rules)  ·  service.ts (owner-scoped writes)
              │
   Kernel: src/lib (time, days, copy, zones) · src/server (lock, action, memo, undo-seal)
              │
   PostgreSQL 17 (Prisma 7) · Google OIDC + Calendar · OpenRouter · Web Push
```

**Invariants worth knowing** (the full list is in [CLAUDE.md](CLAUDE.md)):

- **The owner comes from the server session only.** Every query is scoped by that id; no id is ever accepted from the browser.
- **Multi-row writes hold the owner row lock** (`SELECT … FOR UPDATE`) inside one transaction; idempotency comes from unique keys and request ids, so a double press writes once.
- **Time is explicit.** Instants are `timestamptz` read in UTC sessions; calendar days are SQL `DATE` labels in the owner's IANA zone; DST gaps are handled, never shifted.
- **The streak is counted, never stored.** A day counts with 25 minutes of focus or one goal, problem or lesson done; only a bridge is a row.
- **A finished goal is a fixed fact.** Undo exists for almost everything, is sealed by the server and runs once.
- **Scheduled work is two bearer-protected endpoints** called by external schedulers. No queues, no workers.

Read more: [architecture document](docs/architecture/SILSILA-ARCHITECTURE.md) ([PDF](docs/architecture/SILSILA-ARCHITECTURE.pdf)), [features and where they live](docs/architecture/features.md), [43 decision records](docs/architecture/decisions.md).

## Stack

| Layer   | What it uses                                                                                                                                   |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| App     | Next.js 16 (webpack build), React 19, strict TypeScript, Server Components and Server Actions, Zod 4                                           |
| Data    | PostgreSQL 17 through Prisma 7 and its PostgreSQL adapter; versioned SQL migrations                                                            |
| UI      | Tailwind 4 on Silsila's own tokens and type scale (light by default, dark on request), Cormorant Garamond and Inter                            |
| AI      | OpenRouter, pinned to Claude Haiku on Google Vertex with zero data retention; a monthly limit the owner sets                                   |
| Quality | ESLint, Prettier, knip, Vitest (1,400+ tests, database suites on a disposable PostgreSQL), Playwright with axe in Chromium, Firefox and WebKit |
| Hosting | Render (Docker), Supabase PostgreSQL, cron-job.org, GitHub Actions for CI, backups and uptime                                                  |

## Run it locally

Requires Node.js 22.12+ (24 LTS recommended), pnpm 11, and PostgreSQL 17+ or Docker.

```sh
cp .env.example .env      # set CRON_SECRET and AUTH_SECRET (openssl rand -base64 32), OWNER_EMAIL
pnpm install
docker compose up -d db   # if PostgreSQL is not already running
pnpm db:generate
pnpm db:deploy
pnpm db:seed              # example data only; never against a personal database
pnpm google:fake          # in another terminal: a loopback Google, no OAuth client needed
pnpm dev                  # http://localhost:3000/today
```

With the fake provider (uncomment its block in `.env.example`), sign-in uses `FAKE_LOGIN_EMAIL` (default `owner@example.com`). Every variable is in the [environment reference](docs/engineering/environment.md); in production the server refuses to start with a missing or invalid one and names it without printing its value.

To rehearse the production image: copy `.env.docker.example` to `.env.docker`, set the secrets, then `DB_PORT=5433 docker compose --profile app up --build`.

## The gate

Every work item passes the same gate before it merges:

```sh
pnpm lint                 # eslint + prettier --check
pnpm typecheck            # prisma generate + next typegen + tsc
pnpm exec knip            # no unused files or exports
pnpm test:ci              # every test; TEST_DATABASE_URL = a disposable migrated database
pnpm build                # next build --webpack
pnpm test:e2e             # browser journeys + axe (also :firefox and :safari)
pnpm docs:check           # documentation links
```

A schema change also needs a clean deploy on a fresh database, an upgrade test from the previous migration, a drift check and the seed run twice. One journey loads every page and fails on any page error, console error or CSP violation. CI runs the gate on every work branch and on `main`; Render deploys `main` only after it passes.

## Production

| Part       | What runs it                                                                                                                 |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------- |
| App        | Render web service, Docker image from this repository; deploys `main` after CI                                               |
| Database   | Supabase PostgreSQL 17, session pooler                                                                                       |
| Domain     | `usesilsila.me`, HTTPS with HSTS                                                                                             |
| Schedulers | cron-job.org (reminders every minute, calendar sync every few minutes) and a GitHub Actions caller                           |
| Monitoring | An uptime monitor and an hourly GitHub workflow on `/api/health`, which also reports whether the latest migration is applied |
| Backups    | A daily GitHub Actions dump, restore-checked and age-encrypted to the owner's key                                            |

A release is live only when Render's deployment for its commit shows `success`; a migration is applied to production, after a verified backup, before its merge. See [deployment](docs/engineering/deployment.md), [operations](docs/engineering/operations.md) and [backup and restore](docs/engineering/backup-restore.md).

## Security

Google OIDC with PKCE, state and nonce, allowlisted to one verified email; server-side sessions stored as token hashes; httpOnly, SameSite=Lax, Secure cookies; a nonce CSP, HSTS and per-IP rate limits; Calendar refresh tokens encrypted with AES-256-GCM; cron endpoints behind a bearer secret; Undo payloads sealed with an HMAC and single-use; logs in a fixed vocabulary that never holds tokens or personal text. A security review in December 2026 found no way in from outside or from another account. See [security](docs/engineering/security.md) and [SECURITY.md](SECURITY.md).

## Documentation

| Document                                                                                                                                            | What it is                                             |
| --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| [CLAUDE.md](CLAUDE.md)                                                                                                                              | The map: current state, code map, invariants, commands |
| [docs/README.md](docs/README.md)                                                                                                                    | The handbook index                                     |
| [Architecture](docs/architecture/SILSILA-ARCHITECTURE.md) · [features](docs/architecture/features.md) · [decisions](docs/architecture/decisions.md) | How it works and why                                   |
| [Roadmap](docs/product/ROADMAP.md) · [release criteria](docs/product/RELEASE-CRITERIA.md) · [brand](docs/product/brand-system.md)                   | Where it is going and what it looks like               |
| [Contributing](CONTRIBUTING.md) · [changelog](CHANGELOG.md) · [history](docs/HISTORY.md)                                                            | The work item workflow, what changed, the archive      |

## Limits, on purpose

- **One owner.** The code refuses a second workspace; sign-up for others is a separate project.
- **Free hosting tiers.** The first request after idle can be slow, and the database is small.
- **Voice** uses the browser's own recognition, outside the zero-retention AI path, behind an explicit consent.
- **The logo** is a documented provisional mark until the official artwork arrives.

Formerly CareerOS: the package, database, cookies and export schema still say `careeros`.
