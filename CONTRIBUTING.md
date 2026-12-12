# Contributing to Silsila

Silsila has one owner and is built in small work items. Start with [running it locally](README.md#run-it-locally) and the [engineering handbook](docs/README.md). Use Node.js 24 and the pnpm version in `package.json`. Tests and browser checks use disposable databases only; never point them at the personal database or a real Google account.

## Work item workflow

1. **Name it.** One work item, `WI-NNN`, one outcome, started only on the owner's word. Read the relevant code, `prisma/schema.prisma`, migrations, tests and ADRs first, and pick the smallest correct change.
2. **Branch** from current `main`: `feat/wi-NNN-short-name`, `fix/…` or `chore/…`.
3. **Build inside the existing boundaries.** Pure rules in a domain file, writes in a service under the owner lock, the owner resolved on the server and never taken from the browser, planned and actual time kept apart. Create database clients only through `src/lib/database.ts` (UTC sessions, ADR-009); store instants as `timestamptz` and calendar labels as `DATE`.
4. **Schema changes** get a new migration (existing ones are immutable), an upgrade test from the previous migration, a drift check, the seed run twice, and a bump of `LATEST_MIGRATION` in `src/server/health.ts`. Keep a migration expand-only: the running code must still work once it is applied, because it is applied to the personal database before the merge (verified backup first, [checklist](docs/engineering/backup-restore.md)), always with an explicit `DATABASE_URL`: a bare `pnpm db:deploy` goes to the local `.env` database.
5. **Tests** cover the changed rules (pure tests) and invariants (database tests). Existing tests are contracts: never delete or weaken one to make new work pass.
6. **Docs in the same change:** a changelog entry under "Unreleased" (what the owner sees and the migration name), the status lines in `CLAUDE.md`, [features](docs/architecture/features.md) when a feature changes, an ADR when a decision changes, and `docs/WI-NNN-HANDOFF.md` with the gate results and any owner steps. When the new handoff lands, the oldest of the last ten leaves `docs/` in the same commit ([HISTORY](docs/HISTORY.md)).
7. **Push the branch** and wait for its Quality run to be green (WI-138): the dependency audit, lint, docs links, migrations and the seed, every test, knip, the build, the image and the Chromium journeys. Then **merge** with `git merge --no-ff` into `main` and push. Render deploys `main` only after CI passes on the merge commit, and a merge is live only when Render reports `success` for that commit; a green CI or `/api/health` does not prove it. No force-push to `main`; roll back with reviewed revert commits.
8. **Rumi changes** are also run against the real model by the owner before the merge (`scripts/rumi-eval.ts`, with the owner's key, never in CI).

Commit subjects follow Conventional Commits (`feat(scope): …`, `fix:`, `docs:`, `chore:`). Never commit secrets, dumps, build output, screenshots of the personal workspace or real personal fixtures; local audits, mocks and PDFs go in `output/` (ignored).

## The gate

```sh
pnpm exec prisma format
pnpm db:generate
pnpm lint
pnpm typecheck
pnpm exec knip           # no unused files, exports or dependencies; CI fails on one
# TEST_DATABASE_URL and DATABASE_URL set to the same fresh, migrated disposable database:
pnpm test:ci
pnpm build
pnpm test:e2e            # UI work; CI runs it on every push, branches included
pnpm test:e2e:safari     # UI work, WebKit; CI runs it weekly and by hand (WebKit workflow)
pnpm test:e2e:firefox    # UI work, Firefox (WI-145); local only
pnpm docs:check
git diff --check
# A schema change also: a clean db:deploy on a fresh database, the upgrade test, the seed twice
# (scripts/verify-seed.ts), and the drift check (prisma migrate diff --exit-code), which CI does not run.
```

`pnpm test` skips database suites without `TEST_DATABASE_URL`; it is not release evidence on its own. UI work is also checked in a browser at about 1440 and 390 px, light and dark: no console errors, no horizontal overflow, axe clean. The every-page journey fails on any page error, console error or CSP violation.

## Review checklist

Owner scoping and the session boundary, validation, the lock and transaction, DST and DATE handling, empty and error states, Undo for every write that hides something (sealed, run once), one primary per page, one switch for an on/off, the type scale, the owner's words on screen (a goal, never a block), keyboard and phone behaviour, what reaches an AI model (ADR-022, ADR-024, ADR-030, ADR-042), log vocabulary ([security](docs/engineering/security.md)), and docs. A green build does not prove data safety or accessibility.
