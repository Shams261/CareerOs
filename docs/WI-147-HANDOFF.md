# WI-147 handoff: Practice as the one DSA workspace

Date: 2026-12-01. The owner asked for the DSA roadmap and Practice to become one workspace: three phases (Essentials, Variations, Advanced), each pattern as Learn then Practice, scheduling of a problem or a lesson, and the legacy DSA roadmap entry retired without losing a record. Migration: `20261201000000_practice_workspace`.

Everything here was built and verified locally on disposable databases. **Nothing was committed, pushed, deployed or applied to production.** The owner's steps are at the end.

## 1. What changed for the owner

- **Practice has three phases and the whole bank.** Essentials (133), Variations (44), Advanced (42) and All problems are links (`/dsa?phase=essentials|variations|advanced|all`). None is locked. A phase named in the address wins; otherwise the phase last opened in this browser; otherwise Essentials.
- **A pattern opens as Learn, then Practice**, with one line on what it is for, what comes before it, and **Copy topic for ChatGPT** (the curriculum's own study prompt, copied only on a press; nothing is sent anywhere). A later phase links back to the same fundamentals instead of repeating them. A pattern with nothing in the open phase is not listed.
- **One next action** in the header: the next lesson not done in the working pattern, then the next problem not tried, in curriculum order.
- **Due today** lists every revision due, problems and lessons, from every phase, whatever phase is open.
- **Progress** reads `X of Y solved independently`: distinct problems with at least one attempt solved on your own, over every active problem of the phase. Filters never change it. Lessons done, problems attempted and Solid now are counted beside it, each on its own, with the all-phases total.
- **Filters:** status, difficulty, a search of the open phase, and "Search all phases" for the whole bank. All of it lives in the address, so Back and refresh keep it.
- **Your own problems** start unclassified and wait under All problems → Needs classification until you choose a phase on Add or Edit. A problem is never put in a phase because of its name.
- **Lessons** (`/dsa/learn/<id>`) are the DSA roadmap's own items shown inside Practice: notes, references, Copy the study prompt, Mark done, the concept revision and its cards work as before, on the same records. Marking a lesson done never records a coding attempt.
- **Schedule** a problem (⋯ → Schedule) or a lesson (Schedule on its page) through the plan's own block form. Today's block details link to what the block is for.
- **Roadmap** no longer lists the DSA curriculum once it is cut over. The other four default roadmaps, your own roadmaps and archived ones are untouched. An old link or bookmark of the DSA roadmap leads to Practice; one with `#item-…` leads to that lesson or that problem.

## 2. Design decisions

Recorded as [ADR-032](architecture/decisions.md#adr-032--practice-presents-the-dsa-curriculum-a-versioned-manifest-classifies-it).

- **Nothing is copied or merged.** A problem is still one `DsaProblem`; a lesson is still its `RoadmapItem`. Practice presents the DSA roadmap's lessons through a stable key (`Roadmap.key = 'dsa-patterns'`), never through its title.
- **One reversible switch.** `Roadmap.surface` (`ROADMAP` or `PRACTICE`) decides where the DSA curriculum is presented. Links, the Roadmap list and the old address all follow it (`src/lib/item-href.ts`), so a rollback restores the old behaviour exactly.
- **A versioned manifest** (`src/features/dsa/manifest.ts`, version 1) holds the phase, pattern, technique tags and order of the 219 baseline problems, the role and pattern of the 47 legacy lessons, the taxonomy, and four short lessons for genuine gaps. The migration only adds empty columns; classification is data, applied by `pnpm dsa:reconcile`.
- **No shared topic is renamed.** `DsaTopic` is global, so "Trees", "Greedy & Intervals" and "Design a class" keep their names and show the labels "Trees & BST", "Greedy" and "Design a Class". New topics: Foundations, Intervals, Expand Around Center, Practical Coding, Code Review & Bug Squash.
- **Identity is the normalized LeetCode slug**, checked against the number in the stored note where there is one. A title that only looks like a baseline problem is flagged, never applied; two rows with one identity are flagged, never merged. Anything unresolved blocks the cutover.
- **Only empty fields are filled.** A problem that already has a phase, an item that already has a role and a roadmap that already has a key are never written again, so the backfill is idempotent and the owner's own choices win.

## 3. Schema

`prisma/migrations/20261201000000_practice_workspace/migration.sql`, additive only (no drop, no rewrite):

| Table         | Added                                                                                                                                                                                   |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DsaProblem`  | `phase` (`DsaPhase?`), `techniques` (`text[]`, default empty), `curriculumOrder` (`int?`), index `(userId, phase)`                                                                      |
| `Roadmap`     | `key` (`text?`), `surface` (`RoadmapSurface`, default `ROADMAP`), unique `(userId, key)`                                                                                                |
| `RoadmapItem` | `practiceRole` (`PracticeRole?`: concept, explanation, exercise, question, revision, resource)                                                                                          |
| `TimeBlock`   | `dsaProblemId`, `roadmapItemId` (both optional, `ON DELETE SET NULL`), their indexes, and `CHECK time_block_one_target`: at most one of the interview round, the problem and the lesson |

`LATEST_MIGRATION` in `src/server/health.ts` names it, so `/api/health` answers 503 until the migration is applied: **apply it before the merge**, as for every migration.

## 4. Changed files

- **New, DSA:** `src/features/dsa/manifest.ts`, `reconcile.ts` (pure), `classify.ts` (`preflight`, `applyManifest`, `setDsaSurface`), `workspace.ts` (the pure view model), `phase-tabs.tsx`, `copy-topic.tsx`, `legacy-redirect.tsx`; `src/app/dsa/learn/[id]/page.tsx`, `src/app/dsa/item/[id]/page.tsx`.
- **New, shared:** `src/lib/item-href.ts` (`itemHref`, `inPractice`), `src/features/schedule/target-form.tsx`, `scripts/dsa-reconcile.ts` (`pnpm dsa:reconcile`), `scripts/e2e-curriculum.ts`, `e2e/practice-bundle.ts`.
- **Practice:** `src/app/dsa/page.tsx`, `src/app/dsa/[id]/page.tsx`, `src/features/dsa/{page-data,pattern-groups,library-filters,forms,service}.ts(x)`.
- **Scheduling:** `src/features/schedule/{domain,editing,page-data}.ts`, `src/features/today/{page-data,agenda,domain}.ts(x)`, `src/app/today/page.tsx`.
- **Roadmap and consumers:** `src/app/roadmap/page.tsx`, `src/app/roadmap/[id]/page.tsx`, `src/features/roadmap/service.ts`, `src/features/attention/domain.ts`, `src/features/ai/service.ts` (revision deck), `src/features/command/service.ts` (⌘K), `src/features/noticed/service.ts`, `src/features/jobs/{formats,formats-service}.ts`, `src/features/jobs/application/formats-card.tsx`, `src/features/prep/page-data.ts`, `src/app/jobs/[id]/prep/[docId]/page.tsx`, `src/features/agent/{tools,page-context}.ts` (Rumi).
- **Onboarding and import:** `src/features/curriculum/copy.ts`, `scripts/lib/roadmap-import.ts`.
- **Platform:** `prisma/schema.prisma`, the migration, `src/server/health.ts`, `package.json` (`dsa:reconcile`), `src/app/app.css` (one dead rule removed).
- **Tests:** `tests/practice-workspace.test.ts`, `tests/practice-workspace-database.test.ts`, `tests/practice-workspace-migration.test.ts`, one journey in `e2e/journeys.spec.ts`, and a one-line fix in `tests/practice-security.test.ts` (section 9).

## 5. Reconciliation: before and after

Run on a disposable database (`silsila_wi147`) holding the owner's local bundle (`roadmap-bundle.json`, outside the repository, read only) imported the legacy way, plus fixture rows for the regression cases.

| Measure                                     | Before               | After apply                                                                    |
| ------------------------------------------- | -------------------- | ------------------------------------------------------------------------------ |
| Baseline problems, verified by slug         | 219 of 219           | 219 of 219                                                                     |
| Essentials / Variations / Advanced          | 0 / 0 / 0            | **133 / 44 / 42**                                                              |
| Unclassified                                | 220 (219 + 1 custom) | 1 (the custom problem)                                                         |
| Title-only, ambiguous, duplicate, unmatched | 0 / 0 / 0 / 0        | 0 / 0 / 0 / 0                                                                  |
| Duplicate assignments                       | —                    | 0 (one row, one phase)                                                         |
| Pattern corrections                         | 47 pending           | 0 pending (Appendix B)                                                         |
| DSA roadmap items                           | 304 (47 + 257)       | 308 (the 4 new lessons)                                                        |
| Items with a role                           | 0                    | 308: 257 question, 16 explanation, 14 exercise, 12 concept, 6 drill, 3 reading |
| Items with no destination                   | 0                    | 0                                                                              |
| Roadmap key / surface                       | none / `ROADMAP`     | `dsa-patterns` / `ROADMAP` until cutover                                       |
| DsaTopic rows                               | 16                   | 21 (5 added, none renamed)                                                     |
| Blockers                                    | 0                    | 0                                                                              |

- **Second apply:** every counter 0 (`topicsCreated`, `problemsClassified`, `itemsMarked`, `supplementsAdded`), `roadmapKeyed` false.
- **User data:** an md5 digest over every preserved column of `DsaProblem` (id, title, link, difficulty, confidence, notes, attempt count and dates, revision stage, dates and outcomes, hidden state), every `DsaAttempt`, every pre-existing `RoadmapItem` (status, dates, notes, asked marks, ordering, revision), `Roadmap` and `TimeBlock` was identical before the apply, after the first, after the second, after a rollback and after a second cutover.

**Exceptions found**

1. **Two LeetCode numbers repeat in the source bundle:** 746 on Min Cost Climbing Stairs and Prefix and Suffix Search, 778 on Reorganize String and Swim in Rising Water. One of each pair is wrong in the source notes. The manifest keeps the numbers as the source records them (so a stored note still checks against them) and never uses a number as an identity; the slug is unique for all 219. Nothing was corrected by guessing. A test pins exactly these two pairs.
2. **38 problems are listed twice** in the legacy roadmap (257 question items, 219 problems). Both items point at the one problem; Practice lists the problem once.
3. **A custom problem whose title equals a baseline title** (and has no LeetCode link) is flagged `title-only` and blocks the cutover until the owner chooses its phase on the problem. This came up in the browser journey, whose workspace has its own "Two Sum".

**Fundamentals checklist.** Four genuine gaps got one concise lesson each (title, scope, done-when, estimate; the learning itself happens with the copied prompt): Time and space complexity, Recursion and the call stack, Sorting algorithms (all under Foundations), and Dynamic programming: recursion, memoization, tabulation (under 1-D Dynamic Programming). Everything else on the checklist is covered by the 47 existing lessons.

## 6. Integration results

| Consumer                       | Result                                                                                                                                                                        |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Practice (`/dsa`)              | Reads lessons through the roadmap's key in both switch positions; due lessons and due problems in one Due today list                                                          |
| Problem page                   | Phase, pattern label and technique tags in the eyebrow; Back goes to the problem's phase and pattern; "Open in the roadmap" only while the roadmap is shown there             |
| Roadmap overview               | Leaves out a roadmap with `surface = PRACTICE` and its revisions; everything else unchanged                                                                                   |
| `/roadmap/<dsa id>`            | In the browser: `#item-<id>` → `/dsa/item/<id>` → the lesson or the canonical problem; no item → `/dsa`                                                                       |
| Today, Needs attention         | A due lesson reads "Practice · Revise …" and opens its lesson; many fold into one Practice row                                                                                |
| Today, block details           | "Open the problem / lesson: …" for a block with a target                                                                                                                      |
| Plan and Google Calendar       | A scheduled block is an ordinary block: same row, same sync; the target is not sent to Google                                                                                 |
| Weekly review, time totals     | Unchanged: time is counted from `ActualSession` rows, one per session. A target adds no second source, so nothing is counted twice                                            |
| Revision reminders             | Unchanged counts (`TECHNICAL_REVIEW` for items, `DSA_REVISION` for problems); a question item has no roadmap revision, so no item is counted in both                          |
| Revision deck                  | Card rows of a Practice lesson open the lesson                                                                                                                                |
| ⌘K and global search           | A lesson result opens in Practice; a question item is still shown once, as its problem                                                                                        |
| Rumi noticed, Jobs loop, prep  | Item links go through `itemHref`                                                                                                                                              |
| Rumi                           | `get_practice` adds the three phases with solved-independently counts; `get_roadmaps` marks the curriculum as shown on the Practice page; a problem's context names its phase |
| Export                         | Includes the new columns (it exports whole rows)                                                                                                                              |
| Onboarding (`copyCurriculum`)  | A new workspace is classified and starts with the curriculum in Practice; Restore keeps the owner's switch and finds a renamed DSA roadmap by its key                         |
| Repeat import (`importBundle`) | Applies the manifest; never recreates the roadmap, never reverts a corrected pattern, never moves the switch                                                                  |

**Not changed, on purpose:** notification texts (counts only), the Google event body, Focus, the Plan row (it already links to the block's details on Today).

## 7. Regression cases

| Case                                          | Where it is checked                                                                                                                                                      | Result |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------ |
| A Solid problem with three missed revisions   | Database test (kept byte for byte through the backfill); view-model test (still solved, still Solid)                                                                     | Pass   |
| A completed lesson                            | Database test (no `DsaAttempt` created; note and dates kept); journey (lessons done goes up, solved stays)                                                               | Pass   |
| A due lesson                                  | Database test (`revisionDue` with its Practice link); view-model test; browser                                                                                           | Pass   |
| A hidden problem                              | Database test (classified, still hidden); browser (132 of 133 active in Essentials)                                                                                      | Pass   |
| An unclassified custom problem                | Database, view-model and journey: only under All problems → Needs classification, in no denominator                                                                      | Pass   |
| An existing scheduled block                   | Migration test and database test: no target, still valid                                                                                                                 | Pass   |
| A legacy bookmarked item                      | Journey and browser: a lesson bookmark → its lesson; a question bookmark → its problem                                                                                   | Pass   |
| Cross-owner access                            | Database test: another owner's problem or lesson as a target is refused; `itemDestination`, `lessonPage`, `blockTargets`, `saveProblem` answer nothing for another owner | Pass   |
| A due item from another phase stays reachable | View-model test (all four views, under a filter); browser (an Advanced problem due while Essentials is open)                                                             | Pass   |
| A phase filter never changes saved progress   | View-model test; journey (`?q=` keeps `0 of 133`)                                                                                                                        | Pass   |

## 8. Other exercises

- **Fresh onboarding:** `copyCurriculum` on a new workspace: 133 / 44 / 42 classified, DSA roadmap `PRACTICE`, the other roadmap `ROADMAP` (database test).
- **Repeat import:** after the cutover and with the DSA roadmap renamed: no new roadmap, no new item, the switch and the corrected patterns kept (database test).
- **Rollback:** `--rollback` then `--cutover` on the representative database; data digest identical at each step; old links return while rolled back (database test).
- **Backup and restore:** `pnpm db:backup` of the migrated database, then `pnpm db:restore:verify`: restored into a scratch database, 36 migrations, latest `20261201000000_practice_workspace` as the code expects, verified, dropped.
- **Migration:** clean `db:deploy` on two fresh databases; upgrade test from the previous migration with rows in place; `prisma migrate diff --exit-code`: no difference; seed run twice and `verify-seed`: idempotent across 28 tables.

## 9. Gate

| Step                                            | Result                                                                                      |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `pnpm exec prisma format`                       | no change                                                                                   |
| `pnpm lint` (eslint + prettier)                 | clean                                                                                       |
| `pnpm typecheck`                                | clean                                                                                       |
| `pnpm exec knip`                                | clean                                                                                       |
| `pnpm test:ci` on a fresh migrated database     | 164 files, 916 tests passed (database tests included)                                       |
| `pnpm build`                                    | passed (see the dependency note below)                                                      |
| `pnpm test:e2e` (Chromium)                      | 23 of 23                                                                                    |
| `pnpm test:e2e:safari`, `pnpm test:e2e:firefox` | 23 of 23 in WebKit and in Firefox                                                           |
| `pnpm docs:check`, `git diff --check`           | clean                                                                                       |
| Browser, 1440 px and 390 px                     | 9 pages at each width: no horizontal overflow, no page error, no console error (section 10) |

**Found on the way, not caused by this work**

- `tests/practice-security.test.ts` failed on 2026-12-01 for a reason of the calendar: one call used the real clock with the fixed date `2026-11-20`, which passed on 2026-11-21, so the day check answered before the check under test. The call now passes the test's own clock like its neighbours. The assertion is unchanged.
- **Dependency advisories failed the branch's first CI run** (2026-12-01), none of them from this work: `next build` stopped with Next.js's notice that 16.4.3 has known vulnerabilities, and `pnpm audit` reported `cross-spawn` (critical) and `effect` (high), both arriving through the Prisma CLI. A second commit on the branch moves `next` and `eslint-config-next` to 16.4.6 and adds overrides for `cross-spawn` (>= 7.1.0) and `effect` (>= 3.22.1) in `pnpm-workspace.yaml`. After it: `pnpm audit --prod` finds nothing, the build runs twice without stopping, and the whole gate passes again (916 tests, 23 journeys in each of the three browsers).

## 10. Screenshots

In `output/wi-147/` (ignored by git, for the owner only; they show the owner's own curriculum): `practice-essentials`, `practice-variations`, `practice-advanced`, `practice-all-needs-classification`, `practice-search-all-phases`, `lesson`, `problem`, `roadmap-without-dsa` and `today`, each as `-1440.png` and `-390.png`. `output/wi-147/shots.mjs` retakes them against a local server.

## 11. Known limits

- The phase is remembered per browser (a cookie), not per account.
- Scheduling starts from a problem's or a lesson's page. Add a block on Today and Plan has no target picker, and Rumi's plan cards do not set a target.
- The Roadmap page still names its own revisions "Roadmap"; Practice lessons are simply absent from it after the cutover.
- Practice reads two more small queries per page view (lessons, solved ids), both memoized with the other snapshots.
- Checked on emulated widths only. The owner's Android phone is the device check.
- A screen-reader walkthrough was not done; axe (WCAG 2.2 AA) is clean on the Practice page, the whole-bank view and the lesson page.

## 12. Owner steps: migrate

Every step is the owner's. Take them in this order; stop at any step that does not read as described.

1. **Backup first**, verified. Production is PostgreSQL 17, so the check restores into a local PostgreSQL 17 server (the one from `docker compose`, port 5433), not the Homebrew 16:

   ```sh
   DATABASE_URL='<production session-pooler url>' DATABASE_SSL=no-verify pnpm db:backup
   RESTORE_VERIFY_SERVER_URL=postgresql://careeros:careeros@127.0.0.1:5433/careeros pnpm db:restore:verify <the file it names>
   ```

   Write the URL in single quotes: zsh reads a `!` in the password as a history command otherwise. Before the migration the check reports the previous migration as the dump's latest; that difference is expected.

2. **Apply the migration** before the merge (it only adds empty columns; the running app ignores them):

   ```sh
   DATABASE_URL='<production url>' DATABASE_SSL=no-verify pnpm db:deploy
   ```

3. **Preflight, read only**, against production. It reads the new columns, so it runs after the migration. It writes nothing and exits 1 if anything blocks the cutover:

   ```sh
   DATABASE_URL='<production url>' DATABASE_SSL=no-verify pnpm dsa:reconcile --json output/wi-147/preflight-production.json
   ```

   Expect `baseline_matched 219`, `manifest_ESSENTIALS 133`, `manifest_VARIATIONS 44`, `manifest_ADVANCED 42`, `flagged 0`, `items_unknown 0`, `blockers 0`. A `BLOCKER:` line names a record to resolve by hand first (a look-alike custom problem: choose its phase in the app).

4. **Commit, push the branch, wait for green CI, merge, deploy** as usual. The app now runs with the DSA curriculum still under Roadmap and Practice unphased: nothing looks different yet.
5. **Backfill** (fills only what is empty; safe to repeat):

   ```sh
   DATABASE_URL=<production url> DATABASE_SSL=no-verify pnpm dsa:reconcile --apply --confirm=<database name>
   ```

   Run it a second time: every counter must read 0. Practice now shows the phases; the DSA roadmap is still listed under Roadmap as well.

6. **Cut over** (refused while anything is unresolved):

   ```sh
   DATABASE_URL=<production url> DATABASE_SSL=no-verify pnpm dsa:reconcile --cutover --confirm=<database name>
   ```

   The app shows it within three minutes (its snapshots), or at once after any save.

## 13. Owner steps: recover

- **Presentation rollback** (seconds, loses nothing): the DSA roadmap is listed under Roadmap again and every link opens there as before. Phases, roles and lessons stay.

  ```sh
  DATABASE_URL=<production url> DATABASE_SSL=no-verify pnpm dsa:reconcile --rollback --confirm=<database name>
  ```

- **Code rollback:** redeploy the previous commit. The new columns are ignored by the old code; `/api/health` of the old code still passes, since its migration is applied too. Do not drop the columns.
- **Data:** the backfill writes only to columns that were empty (`phase`, `techniques`, `curriculumOrder`, `practiceRole`, `key`), moves the topic link of the 47 corrected problems and adds 4 lessons and up to 5 topics. To undo the topic links, restore `DsaProblem.topicId` from the backup of step 1; nothing else of the owner's is touched.
- **Full restore:** the checklist in `docs/engineering/backup-restore.md`, from the backup of step 1.

## 14. Not done

- When this handoff was written, nothing had been committed, pushed, deployed or changed in production.
- **Since then (2026-12-02), by the owner:** a verified backup (restored into PostgreSQL 17: 35 migrations, 40 plans, 56 blocks, 11 sessions), the migration applied to production, and the read-only preflight on the real rows: 219 of 219 matched, 133 / 44 / 42, 0 flagged, 0 custom, 47 pattern corrections, 304 items with 0 unknown, 4 lessons to add, 0 blockers. These are the numbers of the local run in section 5.
- The reconciliation numbers come from the owner's local bundle on a disposable database. Production holds the same curriculum as of the last import; step 3 confirms it on the real rows before the backfill writes anything.

## Appendix A: the Advanced inventory (42)

By subtraction: the 219 baseline problems minus the 133 Essentials and the 44 Variations. In curriculum order.

| #   | Problem                                                     | LeetCode slug                                                 | Pattern                     | Techniques                                    |
| --- | ----------------------------------------------------------- | ------------------------------------------------------------- | --------------------------- | --------------------------------------------- |
| 1   | First Missing Positive                                      | `first-missing-positive`                                      | Arrays & Hashing            | Cyclic Sort                                   |
| 2   | Convert 1D Array Into 2D Array                              | `convert-1d-array-into-2d-array`                              | Arrays & Hashing            | Matrix Traversal                              |
| 3   | Substring with Concatenation of All Words                   | `substring-with-concatenation-of-all-words`                   | Sliding Window & Prefix Sum | Fixed Sliding Window, Hash Map                |
| 4   | Sliding Window Median                                       | `sliding-window-median`                                       | Heap / Priority Queue       | Two Heaps, Fixed Sliding Window               |
| 5   | Smallest Range Covering Elements from K Lists               | `smallest-range-covering-elements-from-k-lists`               | Heap / Priority Queue       | K-way Merge                                   |
| 6   | Maximum Frequency Stack                                     | `maximum-frequency-stack`                                     | Stack & Monotonic Stack     | Design, Hash Map                              |
| 7   | Count of Range Sum                                          | `count-of-range-sum`                                          | Sliding Window & Prefix Sum | Prefix Sum, Merge Sort                        |
| 8   | Kth Smallest Element in a Sorted Matrix                     | `kth-smallest-element-in-a-sorted-matrix`                     | Binary Search               | Binary Search on Answer, Heap                 |
| 9   | Find Smallest Letter Greater Than Target                    | `find-smallest-letter-greater-than-target`                    | Binary Search               | —                                             |
| 10  | Peak Index in a Mountain Array                              | `peak-index-in-a-mountain-array`                              | Binary Search               | —                                             |
| 11  | Reverse Nodes in k-Group                                    | `reverse-nodes-in-k-group`                                    | Linked List                 | In-place Reversal                             |
| 12  | Remove Duplicates from Sorted List                          | `remove-duplicates-from-sorted-list`                          | Linked List                 | —                                             |
| 13  | Remove Linked List Elements                                 | `remove-linked-list-elements`                                 | Linked List                 | —                                             |
| 14  | Odd Even Linked List                                        | `odd-even-linked-list`                                        | Linked List                 | —                                             |
| 15  | Binary Tree Vertical Order Traversal                        | `binary-tree-vertical-order-traversal`                        | Trees                       | BFS                                           |
| 16  | Binary Tree Level Order Traversal II                        | `binary-tree-level-order-traversal-ii`                        | Trees                       | BFS                                           |
| 17  | Minimum Depth of Binary Tree                                | `minimum-depth-of-binary-tree`                                | Trees                       | BFS                                           |
| 18  | Merge Two Binary Trees                                      | `merge-two-binary-trees`                                      | Trees                       | DFS                                           |
| 19  | Average of Levels in Binary Tree                            | `average-of-levels-in-binary-tree`                            | Trees                       | BFS                                           |
| 20  | Maximum Width of Binary Tree                                | `maximum-width-of-binary-tree`                                | Trees                       | BFS                                           |
| 21  | Path Sum II                                                 | `path-sum-ii`                                                 | Trees                       | DFS, Backtracking                             |
| 22  | Binary Tree Paths                                           | `binary-tree-paths`                                           | Trees                       | DFS, Backtracking                             |
| 23  | Concatenated Words                                          | `concatenated-words`                                          | Tries                       | DFS, Memoization                              |
| 24  | Prefix and Suffix Search                                    | `prefix-and-suffix-search`                                    | Tries                       | —                                             |
| 25  | Index Pairs of a String                                     | `index-pairs-of-a-string`                                     | Tries                       | —                                             |
| 26  | Design Search Autocomplete System                           | `design-search-autocomplete-system`                           | Tries                       | Design, Heap                                  |
| 27  | Rearrange String k Distance Apart                           | `rearrange-string-k-distance-apart`                           | Heap / Priority Queue       | Greedy                                        |
| 28  | Sort Characters By Frequency                                | `sort-characters-by-frequency`                                | Heap / Priority Queue       | Bucket Sort                                   |
| 29  | Employee Free Time                                          | `employee-free-time`                                          | Intervals                   | Heap, Sweep Line                              |
| 30  | Minimum Interval to Include Each Query                      | `minimum-interval-to-include-each-query`                      | Intervals                   | Heap, Sweep Line                              |
| 31  | Sudoku Solver                                               | `sudoku-solver`                                               | Backtracking                | —                                             |
| 32  | Factor Combinations                                         | `factor-combinations`                                         | Backtracking                | —                                             |
| 33  | Generalized Abbreviation                                    | `generalized-abbreviation`                                    | Backtracking                | —                                             |
| 34  | Word Squares                                                | `word-squares`                                                | Backtracking                | Trie                                          |
| 35  | Partition to K Equal Sum Subsets                            | `partition-to-k-equal-sum-subsets`                            | Backtracking                | Bitmask, Memoization                          |
| 36  | Letter Case Permutation                                     | `letter-case-permutation`                                     | Backtracking                | —                                             |
| 37  | Reconstruct Itinerary                                       | `reconstruct-itinerary`                                       | Graphs                      | DFS, Eulerian Path                            |
| 38  | Swim in Rising Water                                        | `swim-in-rising-water`                                        | Graphs                      | Dijkstra's Algorithm, Binary Search on Answer |
| 39  | Number of Longest Increasing Subsequence                    | `number-of-longest-increasing-subsequence`                    | 1-D Dynamic Programming     | Tabulation                                    |
| 40  | Count Unique Characters of All Substrings of a Given String | `count-unique-characters-of-all-substrings-of-a-given-string` | 1-D Dynamic Programming     | —                                             |
| 41  | Longest Increasing Path in a Matrix                         | `longest-increasing-path-in-a-matrix`                         | 2-D Dynamic Programming     | DFS, Memoization, Grid DP                     |
| 42  | Burst Balloons                                              | `burst-balloons`                                              | 2-D Dynamic Programming     | Interval DP                                   |

## Appendix B: pattern corrections (47)

The problem keeps its id, link, attempts and notes; only its topic link moves. No shared topic is renamed.

| Problem                                       | Phase      | Was under                   | Now under                   |
| --------------------------------------------- | ---------- | --------------------------- | --------------------------- |
| Move Zeroes                                   | Essentials | Two Pointers                | Arrays & Hashing            |
| Sort Colors                                   | Essentials | Two Pointers                | Arrays & Hashing            |
| Majority Element                              | Essentials | 2-D Dynamic Programming     | Arrays & Hashing            |
| Missing Number                                | Essentials | Binary Search               | Arrays & Hashing            |
| Permutation in String                         | Essentials | Two Pointers                | Sliding Window & Prefix Sum |
| Linked List Cycle                             | Essentials | Two Pointers                | Linked List                 |
| Middle of the Linked List                     | Essentials | Two Pointers                | Linked List                 |
| Remove Nth Node From End of List              | Essentials | Two Pointers                | Linked List                 |
| Reorder List                                  | Essentials | Two Pointers                | Linked List                 |
| Find Median from Data Stream                  | Essentials | Two Pointers                | Heap / Priority Queue       |
| Generate Parentheses                          | Essentials | Stack & Monotonic Stack     | Backtracking                |
| Coin Change                                   | Essentials | Graphs                      | 1-D Dynamic Programming     |
| Longest Increasing Subsequence                | Essentials | Binary Search               | 1-D Dynamic Programming     |
| Word Break                                    | Essentials | Tries                       | 1-D Dynamic Programming     |
| Longest Common Subsequence                    | Essentials | 1-D Dynamic Programming     | 2-D Dynamic Programming     |
| Unique Paths                                  | Essentials | 1-D Dynamic Programming     | 2-D Dynamic Programming     |
| Jump Game                                     | Essentials | 1-D Dynamic Programming     | Greedy & Intervals          |
| Non-overlapping Intervals                     | Essentials | 1-D Dynamic Programming     | Intervals                   |
| Merge Intervals                               | Essentials | 2-D Dynamic Programming     | Intervals                   |
| Insert Interval                               | Essentials | Arrays & Hashing            | Intervals                   |
| Meeting Rooms                                 | Essentials | 2-D Dynamic Programming     | Intervals                   |
| Meeting Rooms II                              | Essentials | Two Pointers                | Intervals                   |
| Maximum Subarray                              | Essentials | Sliding Window & Prefix Sum | Greedy & Intervals          |
| Counting Bits                                 | Essentials | 1-D Dynamic Programming     | Bit Manipulation & Math     |
| Number of 1 Bits                              | Essentials | 2-D Dynamic Programming     | Bit Manipulation & Math     |
| Reverse Bits                                  | Essentials | 2-D Dynamic Programming     | Bit Manipulation & Math     |
| Longest Palindromic Substring                 | Essentials | Two Pointers                | Expand Around Center        |
| Rotate Array                                  | Variations | Two Pointers                | Arrays & Hashing            |
| Maximum Binary Tree                           | Variations | Stack & Monotonic Stack     | Trees                       |
| Find K Closest Elements                       | Variations | Two Pointers                | Binary Search               |
| Palindrome Linked List                        | Variations | Two Pointers                | Linked List                 |
| Find the Duplicate Number                     | Variations | Two Pointers                | Linked List                 |
| Linked List Cycle II                          | Variations | Two Pointers                | Linked List                 |
| Rotate List                                   | Variations | Two Pointers                | Linked List                 |
| Sort List                                     | Variations | Two Pointers                | Linked List                 |
| Target Sum                                    | Variations | Backtracking                | 1-D Dynamic Programming     |
| Interval List Intersections                   | Variations | Two Pointers                | Intervals                   |
| Minimum Number of Arrows to Burst Balloons    | Variations | Greedy & Intervals          | Intervals                   |
| Palindromic Substrings                        | Variations | Two Pointers                | Expand Around Center        |
| Sliding Window Median                         | Advanced   | Sliding Window & Prefix Sum | Heap / Priority Queue       |
| Smallest Range Covering Elements from K Lists | Advanced   | Sliding Window & Prefix Sum | Heap / Priority Queue       |
| Count of Range Sum                            | Advanced   | Binary Search               | Sliding Window & Prefix Sum |
| Path Sum II                                   | Advanced   | Backtracking                | Trees                       |
| Binary Tree Paths                             | Advanced   | Backtracking                | Trees                       |
| Design Search Autocomplete System             | Advanced   | Heap / Priority Queue       | Tries                       |
| Employee Free Time                            | Advanced   | Heap / Priority Queue       | Intervals                   |
| Minimum Interval to Include Each Query        | Advanced   | Greedy & Intervals          | Intervals                   |

## Appendix C: the legacy DSA roadmap items (304)

- 257 question references: each is its canonical problem (`RoadmapItem.dsaProblemId`, role QUESTION). 219 distinct problems; a problem listed twice in the legacy roadmap stays one problem.
- 47 lessons, by import slug (the source id is the RoadmapItem id, unchanged):

| Import slug                                                                 | Legacy section                         | Role        | Lives under                 |
| --------------------------------------------------------------------------- | -------------------------------------- | ----------- | --------------------------- |
| `dsa-how-to-use`                                                            | How to use this roadmap                | Resource    | Foundations                 |
| `pattern-arrays-hashing`                                                    | Arrays & Hashing                       | Explanation | Arrays & Hashing            |
| `pattern-two-pointers`                                                      | Two Pointers                           | Explanation | Two Pointers                |
| `pattern-sliding-window-prefix-sum`                                         | Sliding Window & Prefix Sum            | Explanation | Sliding Window & Prefix Sum |
| `pattern-stack-monotonic-stack`                                             | Stack & Monotonic Stack                | Explanation | Stack & Monotonic Stack     |
| `pattern-binary-search`                                                     | Binary Search                          | Explanation | Binary Search               |
| `pattern-linked-list`                                                       | Linked List                            | Explanation | Linked List                 |
| `pattern-trees`                                                             | Trees                                  | Explanation | Trees                       |
| `pattern-tries`                                                             | Tries                                  | Explanation | Tries                       |
| `pattern-heap-priority-queue`                                               | Heap / Priority Queue                  | Explanation | Heap / Priority Queue       |
| `pattern-backtracking`                                                      | Backtracking                           | Explanation | Backtracking                |
| `pattern-graphs`                                                            | Graphs                                 | Explanation | Graphs                      |
| `pattern-1-d-dynamic-programming`                                           | 1-D Dynamic Programming                | Explanation | 1-D Dynamic Programming     |
| `pattern-2-d-dynamic-programming`                                           | 2-D Dynamic Programming                | Explanation | 2-D Dynamic Programming     |
| `pattern-greedy-intervals`                                                  | Greedy & Intervals                     | Explanation | Greedy & Intervals          |
| `pattern-bit-manipulation-math`                                             | Bit Manipulation & Math                | Explanation | Bit Manipulation & Math     |
| `pattern-design-a-class`                                                    | Design a class                         | Explanation | Design a class              |
| `design-task-rate-limiter-class-sliding-window-and-token-bucket`            | Design a class                         | Exercise    | Design a class              |
| `design-task-in-memory-file-system`                                         | Design a class                         | Exercise    | Design a class              |
| `design-task-in-memory-key-value-store-with-transactions`                   | Design a class                         | Exercise    | Design a class              |
| `practical-rate-limiter-sliding-window-then-token-bucket`                   | Practical coding for product companies | Exercise    | Practical Coding            |
| `practical-csv-parse-validate-cross-column-rules-dependency-cycle`          | Practical coding for product companies | Exercise    | Practical Coding            |
| `practical-transaction-log-per-user-balances-flag-suspicious-users`         | Practical coding for product companies | Exercise    | Practical Coding            |
| `practical-currency-conversion-as-graph-traversal`                          | Practical coding for product companies | Exercise    | Practical Coding            |
| `practical-mask-card-numbers-in-logs-mini-iam`                              | Practical coding for product companies | Exercise    | Practical Coding            |
| `practical-http-route-matching-with-param-segments`                         | Practical coding for product companies | Exercise    | Practical Coding            |
| `practical-retry-with-bounded-backoff-idempotency-keys-pagination`          | Practical coding for product companies | Exercise    | Practical Coding            |
| `practical-order-products-by-price-with-popularity-tiebreak-discount-rules` | Practical coding for product companies | Exercise    | Practical Coding            |
| `practical-grid-rover-drone-controls-class`                                 | Practical coding for product companies | Exercise    | Practical Coding            |
| `practical-access-log-parsing-into-status-class-metrics`                    | Practical coding for product companies | Exercise    | Practical Coding            |
| `practical-money-arithmetic-in-integer-cents`                               | Practical coding for product companies | Exercise    | Practical Coding            |
| `drill-bug-squash-run-the-failing-test-first`                               | Code review and bug squash drills      | Revision    | Code Review & Bug Squash    |
| `drill-bug-families-off-by-one`                                             | Code review and bug squash drills      | Revision    | Code Review & Bug Squash    |
| `drill-bug-families-stale-state`                                            | Code review and bug squash drills      | Revision    | Code Review & Bug Squash    |
| `drill-bug-families-bad-comparator`                                         | Code review and bug squash drills      | Revision    | Code Review & Bug Squash    |
| `drill-bug-families-unguarded-read-modify-write`                            | Code review and bug squash drills      | Revision    | Code Review & Bug Squash    |
| `drill-code-review-drill-a-pr-with-35-planted-issues`                       | Code review and bug squash drills      | Revision    | Code Review & Bug Squash    |
| `toolkit-minheap-class-from-memory-about-40-lines`                          | JavaScript toolkit                     | Concept     | Foundations                 |
| `toolkit-queue-and-deque-without-shift`                                     | JavaScript toolkit                     | Concept     | Foundations                 |
| `toolkit-sort-always-takes-a-comparator`                                    | JavaScript toolkit                     | Concept     | Foundations                 |
| `toolkit-map-and-set-for-typed-keys-and-insertion-order`                    | JavaScript toolkit                     | Concept     | Foundations                 |
| `toolkit-strings-are-immutable`                                             | JavaScript toolkit                     | Concept     | Foundations                 |
| `toolkit-numbers-and-bits`                                                  | JavaScript toolkit                     | Concept     | Foundations                 |
| `toolkit-recursion-depth`                                                   | JavaScript toolkit                     | Concept     | Foundations                 |
| `toolkit-sorted-container-stand-ins`                                        | JavaScript toolkit                     | Concept     | Foundations                 |
| `book-chapter-18`                                                           | JavaScript toolkit                     | Resource    | Foundations                 |
| `book-chapter-19`                                                           | JavaScript toolkit                     | Resource    | Foundations                 |

Roles: Resource 3, Explanation 16, Question 257, Exercise 14, Revision 6, Concept 8. Unknown destinations: 0.
