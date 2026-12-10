# WI-162 handoff: Rumi acts (merge A: Rumi you can trust; merge B: Rumi does the day's work)

Date: 2026-12-10. Branch `feat/wi-162a-rumi-trust`, cut from `main` at `5e7fdae` on 2026-12-08. Migration `20261209000000_rumi_agent` (one for all three merges). ADR-042. The plan: `output/rumi-plan/WI-162-RUMI-PLAN.md`; the part-by-part notes: `output/rumi-plan/PROGRESS.md` (neither is committed). This file grows at merges B and C.

## 1. Why

Four auditors used Rumi for a morning on 2026-12-08 (`output/review-8/final/report.html`, 55 real answers): "a good reader and a weak doer". The owner took nineteen decisions (D1 to D19, the plan's section 2) and split the work into three merges:

| Merge | Parts                                                                          | What the owner gets                               |
| ----- | ------------------------------------------------------------------------------ | ------------------------------------------------- |
| **A** | 1 the migration · 2 the registry and the eval · 3 trust · 4 words · 5 one chat | Rumi that can be trusted and reads like the app   |
| B     | 6 Rumi reads what the screens show · 7 the daily verbs                         | Rumi does the day's work by words                 |
| C     | 8 the owner's reminder and routine · 9 cost and truth · 10 memory              | the owner's two sentences, and the acceptance run |

## 2. Merge A, as built

| Part | Built                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Commit               |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| 1    | `20261209000000_rumi_agent`: `NotificationType.REMINDER`, `AgentMessage.requestId` (unique per owner) and `questionKey`, `AiUsage.cachedTokens`, `User.remindOwn` (on) and `User.rumiAsksFirst` (off). `LATEST_MIGRATION` in `src/server/health.ts`. A general lock-screen line for `REMINDER` (`push/domain.ts`), which Part 8 replaces by the owner's words.                                                                                                                                                                                                               | `90613b9`            |
| 2    | `src/features/agent/registry.ts` (`TOOL_DEFS` and what derives from it: `TOOLS`, `TOOL_ARGS`, `toolClass`, `unseenId`, `refreshFor`, `changesOf`); `handlers/` (one file per card and write, `CARDS` and `WRITES` maps); `tools.ts` `READERS`. The chat loop branches by class. `suggest_memory` retired. `scripts/rumi-eval.ts`.                                                                                                                                                                                                                                            | `fc9c6d9`            |
| 3    | 3.1 endings: `callEnding`, `streamClock` (`src/features/ai/clock.ts`), "Cut short." with Continue, `CutOff` with Try again, every tool call answered. 3.2 `receipt.tsx` under every change and applied card, drawn from the stored answer. 3.3 `stateLine` in the history. 3.4 the refusal comes first. 3.5 one attempt card with Practice's three answers (`quickAttemptIn`). 3.6 Undo claims under the lock (`patchAnswer`, `remove-added-block`). 3.7 hidden areas in the readers, the page context and at the press. 3.8 the request id (`answerFor`, `StillAnswering`). | `8987797`            |
| 4    | `words.ts` (page names, `addGoalsLabel`, `ASK_PLACEHOLDER`); Quiz words in `src/lib/rumi.ts`; reads in the screen's words; the prompt's dates, "tum", one sentence with a card, the streak once (`carriedStreak`); `renderText` with fenced code, inline code and `https:` links, `RumiText` with Copy.                                                                                                                                                                                                                                                                      | `364e05c`            |
| 5    | `/rumi` on the drawer's layout (`src/app/rumi/page.tsx`, `RumiChat` rewritten), `history.ts` and `history-list.tsx`, `drawerStart`, the About line (`readPage(...).about`), Stop (`stops.ts`, `callModel`'s signal), `AGENT_RATE` 60 an hour and 300 a day counted from answers (`checkRate`, `rateRefusal`), `capFor`, one composer field, the log for screen readers, a phone-only focus trap, 44px targets; Explain it as data; Quiz me remembers its consent on the device.                                                                                              | `d772e42`            |
| eval | What the eval on the real model found: the ask-which, lighter-day and remove-card rules; `cardText` and `cardStream` (the text beside a card ends after two sentences or before a list, on the stream and in the saved answer); `claimsCard` with `NO_CARD_MADE` (sent back once) and `NO_CARD_LINE` (a second claim is replaced), off while an earlier card waits (`hasOpenCard`). The eval gained `--runs`, "card:", a Hidden and a Chars column, its own wider claim check, and the answers saved to `output/rumi-eval/`.                                                 | `71f3a7b`, `ba58aeb` |

## 3. Tests

- New: `tests/rumi-agent-migration.test.ts` (the upgrade from `20261208000000_roadmap_revision`), `tests/agent-registry.test.ts` (the contract and the tools snapshot), `tests/rumi-endings.test.ts`, `tests/rumi-trust.test.ts` (3.3 to 3.8, the architect's probes C2, C3, C4, C7, C8, A1, A2, the card text and the card claim), `tests/rumi-words.test.ts` (the vocabulary test over every agent file, the prompt's rules, the renderer), `tests/rumi-chat.test.ts` (limits, History, prompts, Stop, the drawer, Explain).
- Changed on purpose, each with a comment: `agent-plans` (`suggest_memory`), `agent-cards` (the attempt card), `agent-writes-database` (Undo removes the added goal), `agent-domain`, `areas`, `ai-database`, `command`, `command-database` (the words, Quiz me), `agent-database` (`goals`, the limit from the constant), `roadmap-wi159` (the ⋯ Rumi group), and e2e wordings ("Undone", "Ask Rumi", "Rumi", the drawer opening today's conversation).
- New e2e: the move card's Undo after 9 s; the plan card's Undo after a reload; a cut answer with Continue and an empty one with Try again; code at 390px (indentation, Copy, "Tue 17 Nov", no sideways scroll); one screen at 390; History and the drawer; the hour's limit returning the question (`scripts/e2e-rumi-limit.ts`).

## 4. The eval on the real model

The owner ran it with their own key on `silsila_rumi_eval` (Claude Haiku 5.5, pinned, zero data retention).

| Run                                     | Result                                                                |
| --------------------------------------- | --------------------------------------------------------------------- |
| 2026-12-09, first                       | Haiku 21 of 25                                                        |
| 2026-12-09, beside Sonnet               | Haiku 18 of 25, Sonnet 5.5 19 of 25 (`--model`); the owner kept Haiku |
| 2026-12-10, `--runs 3`, after the fixes | **Haiku 69 of 75**, US$0.045                                          |

Pass rate per prompt on 2026-12-10: every prompt 3 of 3 except #7 (0 of 3), #18 (2 of 3), #19 (2 of 3), #21 (2 of 3). The prompts that failed on 2026-12-09 (#9 "move it to tomorrow", #10 and #11 the text beside a plan card, #17 the week's goals, #23 "lighten the day") passed 3 of 3. #18 and #19 each said "Here is a card" once without making one; the guard of `71f3a7b` and `ba58aeb` was built for exactly that and has not met the real model yet. #21 once said "study block": left to the prompt, since "block" is a fair word in a study answer.

**Known fails, on purpose:**

- **#7** (a long study answer in full depth): cut at 3,000 output tokens on every run. Fixed in merge C (Part 9, two ceilings).
- **#17** ("is hafte ke teen goal set karo"): passes today because Rumi says it cannot set the week's goals; merge B gives it `add_goals`, and the case then expects the card.

## 5. The cut answer (plan 3.1, ARCH-1)

The live failure was a long answer cut mid-word and stored as whole. Its cause is the 3,000-token ceiling: on both models the call ended with `finish_reason: length` at exactly 3,000 output tokens. Most of those tokens are never shown: at 3,000 output tokens the visible answer was 848, 2,498 and 3,214 characters (about 200 to 800 tokens). Claude Haiku 5.5 thinks by default (adaptive thinking) when the request sends no thinking setting, and that thinking counts as output and against `max_tokens`. Short answers show it too (#1: 393 tokens for 480 characters). Merge A makes a cut answer visible (Cut short, Continue) and the eval now prints the hidden tokens (Hidden, from OpenRouter's `completion_tokens_details.reasoning_tokens`). Merge C sets the two ceilings and tries OpenRouter's `reasoning` setting lower or off for chat, measured with the eval, since it may change how well Rumi picks tools.

## 6. Decisions I took (say if any is wrong)

- Undo claims the change under the lock and runs the restore after it (the restores open their own locks, and `locked()` is not re-entrant); a failed restore gives the claim back. Same guarantees as "one lock", far smaller change.
- The text beside a card is cut by code, not trusted to the prompt (the owner's choice between the two). Six characters are held back on the stream so a list marker never shows; a model that ran out of room beside a card is not marked "Cut short".
- A card claimed in words is caught by a list of English and Hinglish patterns; a bare "I put it on a card" stays an offer ("until you tell me and I put it on a card"). The eval has its own wider check, so the two never share a blind spot; over the 75 saved answers both flag exactly the two false claims and none of the offers.
- The drawer is `aria-modal` with a Tab trap on a phone only; on a laptop it sits beside a usable page.
- Handlers live in `handlers/` (`tools.ts` already existed); the words stay in the client-safe `text.ts` and the contract test holds them to the registry; `propose_blocks` is its own class, `plan`.
- Export and the reset scripts needed no change (export takes every `AgentMessage` and `AiUsage` column; the scripts delete whole tables).

## 7. Owner steps

1. **Step 0, done (2026-12-08):** Talk on the Android phone. English was heard right; "kal subah 9 baje ka goal add karo" was heard as "call subha no bajega goal add Karo" with Hindi and Hinglish chosen: the phone's recognizer, not the app. Typing works. Rumi also invented the title "Study goal" for an untitled goal: merge B asks for the title instead.
2. **Before merge A (done 2026-12-10, "migration done"):** apply the migration to production: `pnpm db:backup`, `pnpm db:restore:verify <file>`, then `pnpm db:deploy` against the Supabase URL; say "migration done". The release before this one runs on the migrated database unchanged (the upgrade test).
3. Push, CI, your yes, the merge.

## 8. Gate

All green on 2026-12-10: `prettier`, `lint` (0 errors; the 32 warnings were there before), `typecheck`, `knip`, `test:ci` (209 files, 1,315 tests), `build`, `test:e2e`, `test:e2e:safari` and `test:e2e:firefox` (32 of 32 each), `docs:check`, `git diff --check`. Migration: clean deploy on a fresh database, both drift checks, the seed twice, the upgrade from `20261208000000_roadmap_revision`. The owner looked at `/rumi` and the drawer at 1280 and 390 on the dev server before Part 5's commit.

## 9. Merge B, as built (2026-12-10)

Branch `feat/wi-162b-rumi-verbs`, cut from `main` at `14d1aa8` (merge A live). No migration.

| Part | Built                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Commit       |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------ |
| 6    | `get_goals` (`tools.ts`) through Home's and Goal's loaders: each goal with `goalId`, kind, day, `times` (`blockId`), done, progress, `cannotChange`; `todayGoals` in Home's order; `now` (running, on or next, by `launcherState`); the week's line from `weekNumber`; job steps while Jobs is on. Moved, unchanged: `launcherState` to `schedule/launcher.ts`, `forDay`/`untimedGoals` to `week/day-goals.ts` (Today re-exports them; agent importing Today would be a new `agent ↔ today` pair). `get_jobs` sends `nextStep` and `move`; `get_activity` has `thisWeek`; "Rumi knows" as its own list; every read capped at 4,000 characters (`trimLists`). | `4c179c1`    |
| 7    | The services' in-lock forms; the writes `add_goal`, `start_goal`, `finish_goal`, `log_work`, `move_goal`, `add_application` (at once), `remember`; the cards `add_goals`, `add_units`, `offer_start`, `ask_first`; undo kinds `remove-added-goals`, `reopen-goal`, `move-goal-back`, `remove-logged-work`, `cancel-start` (`cancelStartIn` in `execution/`); `Receipt` with a one-minute Cancel; Settings' "Ask before changing anything"; Home's questions. `add_block` retired.                                                                                                                                                                            | `568bb5f`    |
| eval | Merge B's eval findings: "goal" for "block" beside a card (`cardText`, whole words on the stream); Cancel puts a paused time back as it was; prompt rules for "aap", gendered verbs and day-first dates; the eval's #17 accepts a refusal naming the limit, its card check ignores a negation.                                                                                                                                                                                                                                                                                                                                                               | (this merge) |

**Tests:** `tests/rumi-goals.test.ts` (8), `tests/rumi-verbs.test.ts` (13); changed on purpose with comments: the trust tests (the Target card and `add_goal`), the write tests (`add_goal`, sixty a day), the application test (at once, the duplicate card), the registry contract (stored-only kinds, card words for every write), the prompt-list tests, the tools snapshot; e2e: the application at once, and the day's verbs from the drawer at 390 (each Undone, the switch).

**The eval (one run, 2026-12-10):** 28 of 32, and no change made that was not asked for. Fixed from it: #10 ("blocks" beside a card), #17 (the fixture's week held six goals, so the card was rightly refused; the case now accepts a refusal that names the limit; the answer said "Aap bata dijiye"), #24 (the eval's own card check read "I haven't made a card" as a claim; the answer wrote "Dec 8, Dec 9"). **The card guard fired on #18, #24 and #32** (an answer said a card was ready and was sent back): 3 answers in 32. Why it fires is for merge C (Part 9) to measure.

**Decisions I took:** there is no "discard a session" path in Focus, so the one-minute Cancel is new and lives once, in `execution/`; Rumi moves a goal only within its week (a carry into next week could not be undone cleanly; the Goal page's Move does it); Not done after Rumi's Done keeps minutes logged with it (the existing path); Home's date picker is now named by the date it shows (WCAG 2.5.3, found by the phone journey).

## 10. For merge C

- Two ceilings (D12) and the reasoning setting (section 5); the card guard's rate and cause; the number check's rate (D14); the eval's checks for "aap", gendered verbs and month-first dates; the acceptance table of the plan's 10.2 with screenshots.
- WI-163 is the delete of what WI-152 and WI-153 hid (it was called WI-162 before this plan).
