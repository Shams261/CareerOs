# WI-154 handoff: six Practice bugs

Date: 2026-12-06. No migration. Branch `fix/wi-154-practice-bugs`, cut from `main` at `c6c77c3`. Evidence: the review of 2026-12-06, `output/review-4/arch/report.md` (ARCH-1 to ARCH-5, ARCH-11) and `output/review-4/ux/report.md` (UX-6); the folder is not committed.

## 1. Why

Three reviewers used Practice on their own copies and reproduced six faults where WI-094 (the ladder), WI-149 (one-tap logging) and WI-153 (areas) meet older code. Each is fixed here with a regression test. The ladder's rule for missed steps is unchanged: the owner has chosen a new rule, and it belongs to WI-155. Here the existing rule ("a step whose day has passed is missed") holds on every path.

## 2. What changed

| Bug | Finding                    | Before                                                                                                                                                                                                 | Now                                                                                                                                                                                                                                                                                    |
| --- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A   | ARCH-1, High               | An attempt on problem B linked whatever DSA session was running, even one for problem A; B's detailed form offered A's minutes; after Done, A's "How did it go?" had none left                         | A running session is linked only when its block is for this problem, or for nothing and is DSA work. The detailed form's minutes follow the same rule. A session is spent only by an attempt on its own problem                                                                        |
| B   | ARCH-2, Medium             | `ladderState` read a passed step as "Due today"; an attempt or Mark revised on it counted it as revised unless a Practice or Today read had settled it first                                           | Every reader sees the settled ladder: a passed step is missed and only a step's own day is due. An attempt and Mark revised settle under the owner lock and write it before deciding. A named step that was missed is refused as "Revision N was missed: its day has passed."          |
| C   | ARCH-5, Medium             | A press whose request failed took the page to the error screen ("Nothing you saved is lost", though nothing was saved). Before hydration a press sent the form as a GET with its fields in the address | "Not saved: no connection. Try again." beside the button; the request id stays, so a retry is deduplicated. Next's redirect and not-found pass through. Every `ActionForm` is `method="post"`: a press before hydration reloads the page with nothing saved and nothing in the address |
| D   | UX-6, Medium               | A session paused under a minute showed on Practice as "Planned today · Start"; paused Focus had only Resume                                                                                            | "Paused · under a minute so far" (or "· 12 min so far") with Resume, never Start. Paused Focus has Done beside Resume; Done goes where a finished session goes ("How did it go?" for a problem)                                                                                        |
| E   | ARCH-4, Medium             | Topics → Edit renamed the shared `DsaTopic` the manifest finds by name; the pattern lost its place, label and links                                                                                    | Renaming a manifest pattern is refused ("This pattern's name comes from the curriculum and can't be changed."). Its edit form has no Name field; Status and Display order stay. A custom topic can still be renamed                                                                    |
| F   | ARCH-3 and ARCH-11, Medium | With Practice off, `/dsa` ran its loaders (and the settle writes) and sent the view model; the layout only hid it. The same for Jobs. A problem showed Interview mentions with Jobs off                | Every page and `generateMetadata` under `/dsa` and `/jobs` asks the area first and returns the off screen (or the area's name as the title) before any loader. The layout's check stays as a fallback. Interview mentions are neither read nor shown while Jobs is off                 |

## 3. Code

- **A:**
  - `dsa/domain.ts`: `sessionServes(session, problemId)` and `SESSION_FOR_SELECT` (the session's category and its block's four targets). A block for nothing has no problem, lesson, interview round or own goal.
  - `dsa/service.ts` `recordAttemptIn`: both the named session (WI-149) and the running one go through `sessionServes`. A session whose block is for this problem is linked whatever its category.
  - `dsa/page-data.ts` `problemPage`: `running` selects `SESSION_FOR_SELECT`; `app/dsa/[id]/page.tsx` computes `defaultMinutes` with `sessionServes`.
  - `finishedSession` (`dsa/page-data.ts`) and `quickAttempt` (`quicklog/service.ts`) count `dsaAttempts` with `where: { problemId }`, so an attempt linked before this fix to another problem's session no longer spends it.
- **B:**
  - `dsa/domain.ts` `ladderState` applies `settleLadder` in memory first; `due` is only `due === today`.
  - `dsa/service.ts`: `recordAttemptIn` and `markRevised` (now `markRevised(user, id, step?, now = new Date())`) settle inside the lock and write the settled fields with the decision.
  - `problemPage` takes `now` and returns the problem settled, so the strip, the line and "Change revision date" read the open step.
  - `dsa/workspace.ts` `problemDue`: a problem with a ladder (`revisionStartedOn`, now an optional field of `WorkProblem`) is due only on its step's own day; a revision date without a ladder stays due until done, as before.
  - `today/attention.tsx`: the bell's revision rows drop a ladder whose step has passed (a snapshot read before midnight).
- **C:** `src/components/action-call.ts` `callAction` (client-safe; `unstable_rethrow` then the shared `ActionState`); `action-form.tsx` calls it and renders `method="post"`. A urlencoded POST to a page is not a server action in Next 16 (`action-handler.js` returns early), so the page renders as for a GET; checked with `next start`.
- **D:** `dsa/recommend.ts`: `DayBlock.paused` and `Recommendation.paused`; `practiceDay` sets `paused` when the block has a session and none is running. `app/dsa/page.tsx`: the eyebrow is `Paused · ${recordedText(...)} so far`. `execution/focus.tsx` `Begin` takes `after`; the paused card's form has Resume and Done (`complete`), and Done pushes to `after`. `executeIn` already completes a paused block (no running session, status PLANNED); no rule was widened.
- **E:** `dsa/service.ts` `saveTopic`: a `UserError` when the stored name is a manifest pattern (`patternMeta`) and the name changes. `dsa/forms.tsx` `TopicForm` has `curriculum`: the name goes as a hidden field. `app/dsa/page.tsx` passes `curriculum={!!patternMeta(t.name)}`.
- **F:** `src/features/areas/gate.tsx`: `areaGate(area)` returns `{ off: <AreaOff/>, user: null }` or `{ off: null, user }` from `owner()` (no extra read), and `areaOffTitle(area)`; `AreaOwner` is the owner type. Used first in `app/dsa/page.tsx`, `dsa/[id]`, `dsa/drill`, `dsa/item/[id]`, `dsa/learn/[id]` (its `load` now takes the owner), `jobs/page.tsx`, `jobs/[id]`, `jobs/[id]/prep/[docId]` and its `mock`. The problem page renders `InterviewMentions` only when `areasOf(user).jobs`.

## 4. Tests

- **Added:**
  - `tests/dsa-domain.test.ts`: a passed step is never due, before or after settling, day by day (B).
  - `tests/practice-workspace.test.ts`: a lapsed ladder step is not due; a date without a ladder is (B).
  - `tests/dsa-database.test.ts`: a late attempt leaves the step missed and keeps the next day; Mark revised on a missed step is refused; without a step it never marks the passed one (B). A manifest pattern's rename is refused and its name and `updatedAt` are unchanged; the same name with its status saves; a custom topic is renamed (E).
  - `tests/quicklog-database.test.ts`: two problems and A's running session: B's one tap and detailed attempt are not linked and take no minutes; B's page offers none and A's does; after Done, A's "How did it go?" offers A's 22 minutes and one tap takes them. A session linked before the fix to another problem's attempt still offers its minutes to its own (A).
  - `tests/practice-recommend.test.ts`: a session paused under a minute is the recommendation with `paused` (D).
  - `tests/action-call.test.ts`: a dropped request answers `{ ok: false, message: 'Not saved: no connection. Try again.' }` with the same form; answers pass unchanged; redirect and not-found are rethrown; `ActionForm` calls it and is `method="post"` (C).
  - `tests/area-gate.test.ts`: the helper per area and flags; every page under `src/app/dsa` and `src/app/jobs` has `areaGate` as its first await in the page and in `generateMetadata`, returns at once when off, and never calls `owner()` itself (F).
  - e2e, the Practice journey: after Start, Pause on Focus; Practice says "Paused · … so far" with Resume and no Start; Resume opens the paused Focus, whose Done leads to "How did it go?" (D). The count stays 27.
- **Changed, each on purpose:**
  - `tests/dsa-database.test.ts` "links only an active owned DSA session…" became "links a running session only when it is this problem's time": the old rule linked any running DSA session (ARCH-1). Its first assertions (a DSA session with no block links; an ended or WORK session does not) are kept; it adds a session for another problem (not linked) and one for this problem in another category (linked).
  - `tests/dsa-database.test.ts` (the WI-094 ladder test) and `tests/practice-security.test.ts` (two tests): `markRevised` now reads the clock, so these calls pass the test's own `now`, as their attempts already did. With the real clock their September and October days are gone and the steps would settle as missed. No assertion changed.
  - `tests/practice-recommend.test.ts`: the `block()` fixture has `paused: false`, and the paused block in the first test says `paused: true`. Its assertions are unchanged.

## 5. Verification

`prettier --write` on the changed files, `pnpm lint` (no errors; the warnings are the unused `cn` imports left by the Tailwind move), `pnpm typecheck`, `pnpm exec knip`, `pnpm test:ci` (185 files, 1083 tests), `pnpm build`, `pnpm test:e2e`, `test:e2e:safari` and `test:e2e:firefox` (27 each), `pnpm docs:check`, `git diff --check`. Every new test was run against the code before the fix and failed there.

## 6. Owner steps

None before the merge: no migration. After the deploy:

1. Start a problem and, while it runs, answer another one: the second is saved without the first one's minutes, and the first one's "How did it go?" still offers them after Done.
2. A revision whose day has passed reads "missed" on the problem page.

## 7. Left

- The new rule for missed steps, and the rest of the Practice redesign, are WI-155.
- Attempts saved before this fix that are linked to another problem's session keep that link (attempts are append-only); they no longer spend that session's minutes.
- ARCH-6 to ARCH-10, ARCH-12 and ARCH-13 (page weight, Start adopting any block that is on, two "next" rules, the page's untested view logic, the lesson page's reads, `itemHref` in Practice, deleting a custom problem) are not in this item.
- A form's native POST before hydration still loses the press (the page reloads); a pressed button is not queued.
- Routes outside the area pages (Rumi's tools, the export) were not part of the gate; WI-153 already filters them by area.
