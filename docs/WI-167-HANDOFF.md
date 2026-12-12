# WI-167 handoff: the rest of the final audit

Date: 2026-12-12. No migration. Branch `fix/wi-167-audit-rest`, cut from `main` at `1dd655c` (WI-166 live). Not committed.

## 1. Why

WI-166 fixed the final audit's two High findings and six Medium (`output/review-10/`, `output/Silsila-Final-Audit.pdf`). The owner then asked for the rest of the list: the other Medium findings, SEC-1 to SEC-6, and the Lows. Four agents worked on separate code areas (Rumi, Jobs, the week/Home/Goal, Practice/Roadmap). I did the shared files (Undo, Settings, Calendar, `src/lib/`, `src/components/`) and joined the work together.

## 2. What changed

**Rumi**

- T2-3: Stop stops.
  - Cause, proven in the built chunks: the Stop server action and the ask route held two copies of `stops.ts`, each with its own empty `Map`, so the Stop never reached the run.
  - The registry now lives on `globalThis` (`Symbol.for('silsila.rumi.stops')`).
  - A Stop pressed before its run registers is kept for 30 s.
  - No tool call runs after a Stop. A change made before it keeps its receipt.
- T2-10: a held card names what it acts on. `named()` in `handlers/held.ts` reads, under the owner, the goal, block, problem or item title, or a waiting reminder's words. `receiptDetail()` drops the verb from the receipt line.
- T2-13: History orders and dates conversations by their last message. A rename keeps `updatedAt`.
- SEC-1: a question going to the model is marked `answering` under the lock. The hour and day limits count those marks, for 120 s. The answer clears the mark in the same transaction, and a failed run clears it too.

**Jobs**

- T2-4: the funnel leaves out a move that was undone (`reachedStages` in `jobs/funnel.ts`, matched by the Undo notes `STAGE_UNDO_NOTES`). History stays append-only.
- T2-11: a job step's Done has Undo (`restore-follow-up`, `restoreFollowUp` in `jobs/applications.ts`). It runs under the lock, checks `followUpVersion` (refused after a newer step or a close), puts the step and its reminders back, and appends a history line.
- T2-12: `companyInitial` takes the first grapheme of a company name.
- T2-16: the search finds closed applications by name (`closedNames`, links, "N more").

**The week, Home and Goal**

- T1-5: Home's Move moves the week goal's day with its time (`followGoalDayIn`, called from `saveBlockIn`).
- T1-6: a second, opposite Carry or Drop is refused in words. The same answer again is a no-op.
- T1-7: the goal that is on now leads Home over a paused one, and "Next" never skips it (`launcherState`, `nextAfter` in `schedule/launcher.ts`).
- T1-9: Goal's Remove has Undo (`restore-week-goal` → `restoreRemovedGoal`): the same id, day, place, links and times, once.
- T1-15: "Move to" answers "Moved to Sun 13 Dec."
- T1-16: a goal counts on its own day (`week/day-goals.ts`).
- T1-12: the routine preview reads "Sat 26 Sep: Night read moves to 21:00–21:30".
- T2-9: a time belongs to its plan's date on both Home and Goal.
- T1-14: on a phone, the day's rows leave room for Rumi's round button.

**Practice and Roadmap**

- T1-8: a pattern is one `DsaTopic` across phases, and the owner's marks name the topic. So Start and Mark done now appear once, on the row where the pattern is worked (`patternPhases`). The banner's words are true ("You marked X done. Next pattern: Y"). A truly per-phase mark needs a migration (section 3).
- T1-11: one next-lesson rule (`roadmap/up-next.ts`; the lesson page uses the `order` rule).
- T1-13: the row reads "This week · Sat", with no tick (the tag shows only while the item is not done).
- UX-11: "Mark done" and "Done" / "Not done" on the ladder. The stored values are unchanged.
- UX-13: counts do not wrap apart.
- SEC-6: links are http(s) only, everywhere one enters (`roadmap/web-link.ts`):
  - the form;
  - `validateBundle`, which covers the import and publish;
  - the curriculum copy;
  - Remove's Undo payload and the `restore-roadmap-item` schema;
  - a link with another scheme is drawn as plain text.

**Shared (mine)**

- SEC-4: every Undo is sealed by the server (`src/server/undo-seal.ts`).
  - The seal is an HMAC over the kind, the payload, an expiry and a nonce, with a key held only in this process.
  - `runAction` adds it (`sealed`), and so do the two actions outside it (`deletes/actions.ts`, `agent/actions.ts`).
  - `undoAction` checks it, runs it once within 15 minutes, and releases it on a failure.
  - The kinds that create a record must be sealed. The removing kinds still run unsealed (a receipt built in the browser).
  - A restart forgets the key, which only ends the Undos still on screen.
  - The key and the used list live on `globalThis`: the journeys showed the build bundles the module twice (the action's layer and the page's), which gave two keys and refused every sealed Undo, the same cause as Rumi's Stop.
- T2-14: `ActionForm` names a field by all its label words.
- T2-15: "What to sync" has one box per group; "Job search" covers interviews.
- T2-17:
  - the AI limit panel no longer repeats Quiz me;
  - the panel is titled Devices;
  - the switch reads "Your reminders";
  - an empty name says "Name is required."
- UX-12 and T2-18 (dates): Home's header and the Target are short dates ("Fri 5 Feb"), with the year when it is not this year (`longDate`).

## 3. Not done

- **T2-18, the status:** a missing application or problem shows the not-found page with HTTP 200. The root `src/app/loading.tsx` starts the stream before `notFound()` runs. Fixing it means moving the loading screen below each route's existence check, a change to every page.
- **Per-phase Practice marks:** needs `User.currentDsaPhase` and a phase in `PatternCompletion`'s key (a migration), if the owner wants it.
- **The type scale** (UX-4, UX-7, UX-8, UX-10, UX-14), UX-9 (the header's 48px jump on Rumi and Focus), and T2-19 (axe target-size with a ⋯ menu open).
- **"It was cancelled"** on an interview has no Undo.
- `readPrepDoc` keeping only https sources (`prep/domain.ts`).

## 4. Tests

New:

- `tests/rumi-wi167.test.ts` (12)
- `tests/jobs-wi167.test.ts` (9) and `-database` (5)
- `tests/week-wi167.test.ts` (7) and `-database` (11, including Goal's Remove Undo end to end with the seal)
- `tests/practice-wi167.test.ts` (14)
- `tests/undo-seal-wi167.test.ts` (5)

Expected words changed on purpose:

- `roadmap-wi159` and `roadmap-wi159-database`: the tick.
- `action-runner`: the seal.
- `e2e/journeys.spec.ts`: Mark done, the label with no tick, and the Devices panel.

## 5. Gates

Lint: 0 errors (23 warnings, all from before). Typecheck and knip are clean. `test:ci`: 218 files, 1,384 tests. Build passes. Journeys: 35 of 35 in Chromium, Firefox and Safari.

## 6. Owner steps

- No migration. Merge after CI, then check Render's `success` for the merge commit.
- On the phone: Rumi's Stop during an answer, and Undo after Remove on Goal.
