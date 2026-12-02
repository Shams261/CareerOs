# WI-148 handoff: Practical Software Engineering

Date: 2026-12-02. The owner asked for a new built-in roadmap, "Practical Software Engineering": 10 sections, 40 items, each one selectable, schedulable, completable and revisable. No migration.

Built and verified locally on branch `feat/wi-148-practical-engineering`. When this handoff was written, nothing was committed, pushed, deployed or changed in production.

**Since then (2026-12-02):** merged as `f4aac52` after a green CI run, deployed, and imported into production by the owner. A repeat of the import read `roadmap_created false`, `items_created 0`, `items_updated 40`: the roadmap and its forty items are there, and nothing was duplicated. Step 4 of section 8 (publishing the default bundle for new workspaces) is still open.

## 1. What changed from the brief, and why

The brief asked for stored practice material and three runnable labs in the repository. While planning, the owner decided against storing anything: an exercise should be created fresh when it is practised, so it is unseen and follows how companies ask now. The decisions:

| Question                                      | Decision                                                                                                                                                                              |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| How much now                                  | All 40 items; sections 1 to 5 (P0) are the place to start                                                                                                                             |
| Stored labs and data                          | None. Each exercise is generated on demand from the item's prompt ([ADR-033](architecture/decisions.md#adr-033--practice-material-is-generated-on-demand-from-a-prompt-never-stored)) |
| The 17 similar lessons in Practice → Advanced | Named as warm-ups on 12 items; not copied, not moved; DSA and Practice untouched                                                                                                      |
| Silsila's own code as material                | No; original, synthetic scenarios only                                                                                                                                                |

## 2. What the owner sees

- **Roadmap → Practical Software Engineering**: ten sections, four items each, `PSE-01` to `PSE-40`.
- **An item** shows Done when, then the exercise as labelled lines: Scenario, Starter, Task, Deliver, Time box, Tool mode, Self-check, and a Warm-up where a Practice lesson fits.
- **Copy the study prompt** now builds the exercise. The stage is chosen in the dropdown beside it and remembered per browser:

  | Stage                  | What it asks the AI tool for                                               |
  | ---------------------- | -------------------------------------------------------------------------- |
  | Generate the exercise  | a fresh exercise for the item; only how to start is said aloud             |
  | A harder variant       | the same skill in a new domain, one step harder                            |
  | Hint, not the answer   | one pointer; no cause, no code                                             |
  | Play the interviewer   | role-play for the time box, with a changed requirement                     |
  | Review my work         | a judgement of the diff or notes pasted in "Add a doubt" against Done when |
  | Debrief and takeaway   | the intended answer, what cost time, one takeaway line for the note        |
  | What companies ask now | how the round is run today, with dated sources or a plain "cannot browse"  |

- **⋯ → Schedule** on any roadmap item (new): the plan's own block form, kind Technical. Today's block details show "Open the item: …".
- **Mark done, the note and the revision** work as on every roadmap item. Installing the roadmap or opening an item marks nothing and plans nothing.

## 3. The rules inside the prompt

Every stage carries these, so a generated exercise is usable:

1. Original and synthetic; no real data, keys, paid accounts or external calls.
2. TypeScript on Node 24 with no dependencies (`node --test`, `node:http` on 127.0.0.1); only syntax Node can strip; local imports with `.ts`.
3. Files written into the empty folder, or one script that creates them.
4. The answer sealed in `FACILITATOR.md` only, until the debrief.
5. A candidate README: commands, expected starting behaviour, task, deliverable, time box.
6. Proof before handing over: the shipped tests pass and one command shows the defect; a diff applies with `git apply --check`; a mock answers, and so does its failure case.
7. Sized to the time box.
8. Background links are for reading only.

## 4. Changed files

- **New:** `scripts/lib/pse-curriculum.ts` (the 40 items, the template, the stages), `scripts/build-pse-bundle.ts` (`pnpm pse:bundle`), `tests/pse-curriculum.test.ts`, `tests/pse-import-database.test.ts`.
- **Import and copy:** `src/features/curriculum/bundle.ts` (`BundleRoadmap.key`, checked for format and duplicates), `src/features/curriculum/copy.ts`, `scripts/lib/roadmap-import.ts` (a roadmap is found by its key before its title; the key is set on create and when missing), `scripts/build-roadmap-bundle.ts` (appends the roadmap to the full bundle).
- **Schedule from a roadmap item:** `src/features/roadmap/{item-body,week-items}.tsx`, `src/app/roadmap/[id]/page.tsx` (passes the owner's day), `src/features/schedule/target-form.tsx` (`kind`), `src/features/schedule/page-data.ts` ("Open the item").
- **Tests and tooling:** `e2e/journeys.spec.ts` (one journey), `scripts/e2e-curriculum.ts`, `package.json`.
- **A fix found on the way:** `src/app/app.css`: the "Clipboard unavailable here" text on the prompt card was below 4.5:1 contrast; no journey had reached that state before.
- **Docs:** ADR-033, CHANGELOG, CLAUDE.md, `docs/architecture/features.md`, `docs/engineering/operations.md`; `docs/WI-138-HANDOFF.md` leaves (last ten).

## 5. Counts

- 1 roadmap, key `practical-software-engineering`; 10 sections; 40 items with unique slugs `pse-01` to `pse-40`.
- Priority: 20 P0 (sections 1 to 5), 12 P1 (6 to 8), 8 P2 (9 and 10).
- Time boxes: 12 of 45 minutes, 22 of 60, 6 of 90: 40 hours in all, 18 of them P0.
- Tool mode: 20 independent, 14 documentation allowed, 6 AI-assisted. Four foundational items (PSE-05, 06, 10, 13) add a second pass with an AI tool.
- 12 items name a warm-up lesson; 14 items carry an official reference link. No item links to stored material.

## 6. Verification

| Check                                       | Result                                                                                                                                                                                                       |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Curriculum (`tests/pse-curriculum.test.ts`) | 10 sections in order, 40 slugs, priorities, every item with the seven labelled lines, a 45/60/90 time box and a Done when; a valid bundle; the prompt fills for all seven stages with nothing left over      |
| Import into a populated workspace           | exactly one roadmap and 40 items added; every other roadmap, item, problem and topic identical before and after; DSA stays in Practice                                                                       |
| Repeat import, after a rename               | no copy; found by key; the done mark, its date, the note and the revision date kept; still 40 items                                                                                                          |
| Fresh workspace (`copyCurriculum`)          | DSA in Practice, the other roadmap, and this one with 40 items; a second copy adds nothing; a workspace that had the curriculum gets only the new roadmap                                                    |
| Scheduling                                  | a block for PSE-12 carries the item, links back with "Open the item", changes nothing on the item; another owner is refused                                                                                  |
| Journey, three browsers                     | open PSE-12, see the specification and the seven stages, copy the prompt, schedule, follow Today's link back, Mark done; axe clean; no overflow at 375 px. 24 of 24 journeys in Chromium, WebKit and Firefox |
| Browser by hand                             | 1440 px and 390 px: the roadmap week, an open item, the Schedule panel; no console error, no horizontal overflow                                                                                             |
| Full gate                                   | prisma format, lint, typecheck, knip clean; `test:ci` 166 files, 925 tests; build; a type-check of the image's build context (without `tests/`); docs check                                                  |

### The generator's rules, tried by hand

Following the copied prompt as a coding agent would, in a scratch folder (nothing kept):

| Item   | What was built                                                  | Result                                                                                                                                                                               |
| ------ | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| PSE-12 | a room-booking class, three passing tests, a one-command report | runs on Node 24 with no install; the report shows the wrong refusal; the cause appears only in `FACILITATOR.md`; the reference fix turns the report right with the tests still green |
| PSE-20 | a reminder module with tests, and a candidate patch             | the patch applies (`git apply --check`)                                                                                                                                              |
| PSE-38 | a local mock API with paging and a forced failure               | the mock answers a page with `nextPage`, and answers 500 and 429 when told to                                                                                                        |

Two things broke on the first try and became rules: my first PSE-12 report did not show the defect, and my PSE-20 defect was caught by the author's own tests. Rule 6 now asks for both proofs; rule 2 names the syntax Node cannot run without a build.

**What this does not prove:** what ChatGPT or Claude will produce on a given day. The rules were shown to be satisfiable; an exercise can still come out too easy, or leak its answer. The first real sessions are the test.

## 7. Known limits

- Quality varies with the tool; Silsila cannot check an exercise before the owner meets it.
- Each session spends a few minutes generating the exercise.
- Rumi can read the roadmap (Study AI is on) but does not generate exercises; nothing in Silsila calls a model for this.
- A re-import replaces the roadmap's prompt template and stages with the code's (as for every imported roadmap); an edit made in the app's Edit roadmap panel is lost on the next import.
- A warm-up is named in text, not linked: a lesson's id differs per workspace.
- Not checked: the owner's Android phone; a screen reader.

## 8. Owner steps

No migration. In order, each one the owner's:

1. Commit, push the branch, wait for green CI, merge, deploy.
2. Backup, verified (PostgreSQL 17 for the check; the URL in single quotes):

   ```sh
   DATABASE_URL="$PROD_URL" DATABASE_SSL=no-verify pnpm db:backup
   RESTORE_VERIFY_SERVER_URL=postgresql://careeros:careeros@127.0.0.1:5433/careeros pnpm db:restore:verify <the file it names>
   ```

3. Add the roadmap to the workspace:

   ```sh
   pnpm pse:bundle
   DATABASE_URL="$PROD_URL" DATABASE_SSL=no-verify pnpm roadmap:import output/pse-bundle.json
   ```

   Expect one row: `Practical Software Engineering`, `roadmap_created true`, `items_created 40`. A second run reads `false`, `0`, `items_updated 40`.

4. Later, for new workspaces: rebuild the full bundle from the sources folder and publish it (`pnpm roadmap:bundle`, `pnpm curriculum:publish`).

**To remove it:** archive the roadmap in the app (a default-curriculum roadmap is archived, never deleted). Nothing else depends on it.

## 9. The forty items

| Item                                                 | Priority | Minutes | Tool mode             | Deliverable                                                                                                                     | Warm-up in Practice → Advanced                                                            |
| ---------------------------------------------------- | -------- | ------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| PSE-01 Repository orientation                        | P0       | 45      | Independent           | A one-page map (a list is fine) and the corrected README line.                                                                  | —                                                                                         |
| PSE-02 Request tracing                               | P0       | 45      | Independent           | A numbered trace of the call path with file and function names, and the one place I would add a log line.                       | —                                                                                         |
| PSE-03 Debugger workflow                             | P0       | 60      | Independent           | The commit that introduced the change, the hypothesis I tested, and the value I watched that proved it.                         | —                                                                                         |
| PSE-04 Requirements and scope                        | P0       | 45      | Independent           | Five to eight clarifying questions ranked by risk, acceptance criteria as checkable statements, and one explicit non-goal.      | —                                                                                         |
| PSE-05 Data transformation                           | P0       | 60      | Documentation allowed | The function, tests for the clean path and each malformed case, and the rejected-rows report.                                   | Practical Coding → CSV parse → validate → cross-column rules → dependency cycle           |
| PSE-06 Business rules                                | P0       | 60      | Independent           | The function, a table of cases as tests, and one sentence on the conflict and my choice.                                        | —                                                                                         |
| PSE-07 State transitions                             | P0       | 60      | Independent           | The state machine, tests for every valid edge and at least three invalid ones, and the history it records.                      | —                                                                                         |
| PSE-08 Incremental requirements                      | P0       | 90      | Documentation allowed | Working code after each part with tests, and three lines on what I would design differently.                                    | Practical Coding → Rate limiter: sliding window, then token bucket                        |
| PSE-09 Reproduce and isolate                         | P0       | 45      | Independent           | A minimal reproduction (a failing test or a five-line script) and one sentence each for expected and actual.                    | Code Review & Bug Squash → Bug squash: run the failing test first                         |
| PSE-10 Logic and boundaries                          | P0       | 45      | Independent           | A regression test that fails before and passes after, the fix, and the family of the bug in one phrase.                         | Code Review & Bug Squash → Bug families: off-by-one (then stale state and bad comparator) |
| PSE-11 Async debugging                               | P0       | 60      | Documentation allowed | A deterministic test for the race, the fix, and a short timeline of the two orderings.                                          | —                                                                                         |
| PSE-12 Unfamiliar repository bug squash              | P0       | 90      | Independent           | The fix, the regression test, and a pull request description: cause, fix, how I verified, what I did not touch.                 | Code Review & Bug Squash → Bug families: unguarded read-modify-write                      |
| PSE-13 Unit tests                                    | P0       | 45      | Documentation allowed | A test file where each test name states a behaviour, and a note on the disagreement.                                            | —                                                                                         |
| PSE-14 Integration and API tests                     | P0       | 60      | Documentation allowed | Tests for the success path, two validation errors, and the dependency failure, each asserting on status, body and stored state. | —                                                                                         |
| PSE-15 Regression and boundary tests                 | P0       | 45      | Independent           | The regression test, three boundary tests, and proof of red then green (the two outputs).                                       | —                                                                                         |
| PSE-16 Flaky or misleading tests                     | P0       | 60      | Independent           | The repaired tests and, for each, the experiment that proved it weak (run alone, run reversed, break the code).                 | —                                                                                         |
| PSE-17 Read a diff                                   | P0       | 45      | Independent           | A five-line summary a teammate could read instead of the diff, and the list of affected callers.                                | —                                                                                         |
| PSE-18 Review correctness                            | P0       | 60      | Independent           | One review comment with the counterexample, written as I would post it, and a failing test for it.                              | Code Review & Bug Squash → Code review drill: a PR with 3–5 planted issues                |
| PSE-19 Review maintainability                        | P0       | 45      | Independent           | Three review comments at most, each marked blocker, suggestion or nit, with the reason.                                         | —                                                                                         |
| PSE-20 Write and defend a review                     | P0       | 60      | Independent           | The full review with a decision and its justification, and my answer to one pushback from the author.                           | —                                                                                         |
| PSE-21 Extend a backend API                          | P1       | 60      | Documentation allowed | The endpoint, tests for limits, bad parameters and cross-tenant access, and the contract in ten lines.                          | —                                                                                         |
| PSE-22 Integrate a third-party API                   | P1       | 60      | Documentation allowed | The client, tests against the mock for each failure, and a note on what I do not retry.                                         | Practical Coding → Retry with bounded backoff, idempotency keys, pagination               |
| PSE-23 Implement a frontend feature                  | P1       | 60      | Documentation allowed | The working form and a short checklist of what I tested by keyboard only.                                                       | —                                                                                         |
| PSE-24 Deliver a full-stack change                   | P1       | 90      | Documentation allowed | The change across the layers, tests at the API, and the order of steps I would release in.                                      | —                                                                                         |
| PSE-25 Concurrency and transactions                  | P1       | 60      | Documentation allowed | A test that fails without the protection, the fix, and one sentence on why I chose it over the alternatives.                    | Code Review & Bug Squash → Bug families: unguarded read-modify-write                      |
| PSE-26 Reliable async workflows                      | P1       | 60      | Documentation allowed | The handler, tests for a duplicate, an out-of-order pair and a retry after a crash, and the key I chose.                        | Practical Coding → Retry with bounded backoff, idempotency keys, pagination               |
| PSE-27 Defensive security review                     | P1       | 60      | Independent           | Findings ranked by impact, each with the fix and a test; no exploit beyond the failing test.                                    | Practical Coding → Mask card numbers in logs; mini IAM                                    |
| PSE-28 Incident investigation                        | P1       | 60      | Independent           | A short incident note: impact, timeline, mitigation, root cause with its evidence, and two follow-ups.                          | Practical Coding → Access-log parsing into status-class metrics                           |
| PSE-29 Legacy refactoring                            | P1       | 60      | Independent           | The characterization tests, the refactor as its own step, and the change as a second step.                                      | —                                                                                         |
| PSE-30 Database and API migration                    | P1       | 60      | Documentation allowed | A numbered plan where every step is safe to stop after, with its verification query and its way back.                           | —                                                                                         |
| PSE-31 CI and dependency troubleshooting             | P1       | 45      | Documentation allowed | The cause, the fix, and the local command that would have reproduced it.                                                        | —                                                                                         |
| PSE-32 Release and rollback                          | P1       | 45      | Independent           | A release note: checks in order, the rollback trigger with a number, the rollback steps and their limits.                       | —                                                                                         |
| PSE-33 Scope an AI-assisted task                     | P2       | 45      | AI-assisted           | The brief, the result, and where the result met or left my criteria.                                                            | —                                                                                         |
| PSE-34 Review an AI-generated patch                  | P2       | 60      | AI-assisted           | The failing test, the corrected patch and one sentence on how I found it.                                                       | —                                                                                         |
| PSE-35 Use AI during debugging                       | P2       | 60      | AI-assisted           | My hypothesis, the suggestion, the evidence that settled it, and what I accepted or rejected.                                   | Practical Coding → Currency conversion as graph traversal                                 |
| PSE-36 Evaluate generated behavior                   | P2       | 60      | AI-assisted           | The checks, the result table and the one requirement that was left out.                                                         | —                                                                                         |
| PSE-37 Paired unfamiliar-repo bug squash             | P2       | 60      | Independent           | The fix and regression test (or exactly where I stopped), and the debrief.                                                      | —                                                                                         |
| PSE-38 API integration and pair programming          | P2       | 90      | Documentation allowed | The client after each part with its tests, and a two-minute spoken walkthrough written down.                                    | —                                                                                         |
| PSE-39 Async engineering case study and handoff      | P2       | 90      | AI-assisted           | The change, the run instructions, the description, the stated trade-off and my answers in the follow-up.                        | —                                                                                         |
| PSE-40 End-to-end AI-assisted engineering assessment | P2       | 90      | AI-assisted           | Questions and assumptions, the change with tests, my self-review, and the walkthrough.                                          | —                                                                                         |
