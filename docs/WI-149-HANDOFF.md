# WI-149 handoff: logging in one tap, and voice that hears Hinglish

Date: 2026-12-02. Step 1 of Version 2, in the order the owner set after the usage audit ([Roadmap](product/ROADMAP.md), "Version 2"). No migration.

Built and verified locally on branch `feat/wi-149-quick-log`. When this handoff was written, nothing was committed, pushed, deployed or changed in production.

## 1. Why

The audit of the owner's 36 days of data showed six sessions and one attempt. The owner corrected the reading: weeks of study were done (interview preparation among them) and not recorded, because recording one problem meant planning a block, starting it, completing it and filling an attempt form of ten fields. Talking to Rumi failed too: the owner speaks Hinglish, the device listened in English (India), and "Rumi" itself came out as "to me".

So the records stay as they are, and the path to them is shortened ([ADR-034](architecture/decisions.md#adr-034--logging-is-one-tap-start-makes-the-block-the-answer-is-the-attempt)).

## 2. What the owner sees

- **A problem → Start.** A length (15, 25, 45, 60 or 90 minutes; 25 by default) and one button. Focus opens already running. No block has to be planned first: a block of yours that is on at that moment becomes this problem's session; otherwise a block is added from now.
- **Complete → "How did it go?"** Focus returns to the problem, which says "N min recorded just now." and offers three buttons:

  | Button              | Saves as |
  | ------------------- | -------- |
  | On my own           | Solid    |
  | With hints          | Okay     |
  | Needed the solution | Shaky    |

  One press saves the attempt with the session's minutes and moves the revision: "Saved as Solid · 25 min. Revision …".

- **The same three buttons without a session.** A length chip beside them (optional) logs the time as well, ending now.
- **Add details** opens the full attempt form as before (pattern, mistake, note, your own confidence).
- **A lesson → Start**, beside Schedule. Complete returns to the lesson.
- **Log what I did**: on Today (beside Add a block), in the command bar, and on a new workspace's first screen. A title, a kind (DSA, System design, Technical, Job search, Other) and a length (25 to 120 minutes): "Logged 60 min · Clipboard take-home." It is refused when that time is already recorded, or while a session is running.
- **Settings → Voice → Language: Hindi and Hinglish.** Rumi reads what that recognition writes (Hindi script with English words in it) as Hinglish and answers in Roman letters. "Rumi" misheard at the start of a sentence ("to me", "hey roomie", रूमी) is put right in the message box.

## 3. Changed files

- **New, `src/features/quicklog/`:** `service.ts` (`startTarget`, `logWork`, `quickAttempt`; `resolveTarget` and `recordPast` inside), `actions.ts` (`startTargetAction`, `quickAttemptAction`, `logWorkAction` through `runAction`, calendar sync after), `start-button.tsx` (`StartTarget`), `quick-attempt.tsx` (`QuickAttempt`), `log-form.tsx` (`LogWorkForm`).
- **Practice:** `src/app/dsa/[id]/page.tsx` (Start in the header; the attempt section is "How did it go?" with the full form under Add details; reads `?block=`), `src/app/dsa/learn/[id]/page.tsx` (Start), `src/features/dsa/page-data.ts` (`finishedSession`), `src/features/dsa/service.ts` (`recordAttemptIn` takes the session the attempt belongs to).
- **Focus:** `src/app/focus/page.tsx`, `src/features/execution/focus.tsx` (`after`: where Complete goes).
- **Today and the command bar:** `src/features/today/header.tsx`, `src/features/today/sections/day-panels.tsx`, `src/app/today/page.tsx` (the first-run link and panel), `src/features/command/service.ts` (`today:log-work`).
- **Voice:** `src/features/agent/voice-domain.ts` (`VOICE_LANGS` label, `fixRumiName`), `src/features/agent/voice.tsx`, `src/features/agent/domain.ts` (one line in the system prompt).
- **Tests:** `tests/quicklog-database.test.ts` (new, five), `tests/voice-domain.test.ts` (three added), `tests/command-database.test.ts` (the new command in two expected lists), `e2e/journeys.spec.ts`.
- **Docs:** ADR-034, CHANGELOG, CLAUDE.md, `docs/architecture/features.md`, `docs/product/ROADMAP.md` (the owner's Version 2 order and the rules already decided for steps 2 and 3), `docs/README.md`; `docs/WI-139-HANDOFF.md` leaves (last ten).

## 4. Rules kept

- A session still belongs to a block (`ActualSession.taskId`). Start and a log write the block and the session in one transaction under the owner lock.
- Start gives its target to the block that is on now only when that block has no interview round, problem or lesson; the routine is not touched (the block reads "Changed for this day").
- One running session per owner: Start while another runs is refused with the existing message, shown as a toast.
- A logged past block never overlaps a recorded or running session.
- A one-tap attempt is an ordinary appended attempt. The same `requestId` returns the attempt already saved; its minutes come only from ended sessions of a block that names that problem and belongs to the owner (1 to 1440). A session is spent by the first attempt logged with it.
- Every problem, lesson and block id is looked up under the owner's id. A question item of the roadmap resolves to its problem.
- Nothing completes or logs by itself.

## 5. Verification

| Check                             | Result                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `tests/quicklog-database.test.ts` | Start makes the block and the running session together; one tap after the session saves the attempt with the session's minutes and links it; the block that is on now takes the target instead of a second block; with no session the time is logged with the answer, and a repeat adds nothing; a session's minutes go to one attempt only (a reload offers nothing, a stale page saves the attempt alone); "Log what I did" is a completed block with its session, refused on overlap; another owner's ids are refused |
| `tests/voice-domain.test.ts`      | the name is put back in English and Hindi forms, only at the start; nothing else is touched; `hi-IN` is the Hinglish choice                                                                                                                                                                                                                                                                                                                                                                                              |
| Journey (attempt)                 | one press "With hints" → "Saved as Okay"; Add details → the full form → Attempts 2; Start → Focus → Complete → back on the problem with "recorded just now" → "On my own" → "Saved as Solid · N min", Attempts 3                                                                                                                                                                                                                                                                                                         |
| Browser journeys                  | 24 of 24 in Chromium, in WebKit (Safari's engine) and in Firefox, with axe and the every-page check                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Full gate                         | prisma format, lint, typecheck and knip clean; `test:ci` 167 files, 933 tests; build; a type-check of the image's build context (without `tests/`); docs check; `git diff --check`                                                                                                                                                                                                                                                                                                                                       |
| By hand, 1440 px and 390 px       | the problem page with Start and the three buttons; the Log what I did panel; no console error, no sideways scroll                                                                                                                                                                                                                                                                                                                                                                                                        |

Two existing journey lines changed, neither weakened: the attempt journey keeps every step of the full form (now behind Add details), and the Practice journey reads "1 of 45 solved" where it read 0, because the journey before it now solves Two Sum on its own.

## 6. Known limits

- **Voice is not verified.** Recognition runs in the owner's browser; no test can hear it. The Hindi recognition is known to take mixed speech better, and the name repair is tested as text, but whether Talk now works for the owner is settled only on the Android phone (section 7).
- With Hindi and Hinglish chosen, the message box shows what was said in Hindi script. Rumi answers in Roman letters. If that reads badly, say so: the remedy would be transliterating on the way in.
- "Log what I did" has no browser journey: it would pass or fail by the minute in which earlier journeys recorded time. Its rules are covered by the database tests and it was checked by hand.
- A one-tap attempt has no note, no mistake and no pattern check. Add details has them.
- A lesson has no "How did it go?": completing its session returns to the lesson, and Mark done stays the owner's press (a completed lesson never creates an attempt, ADR-032).
- Start adds a block for the chosen length even when a later block begins inside it; the owner chose to start now.
- Not checked: a screen reader; the installed app on the phone.

## 7. Owner steps

No migration and nothing to run against production.

1. Commit, push the branch, wait for green CI, merge, deploy.
2. On the Android phone, in Chrome and in the installed app: Settings → Voice → Language → **Hindi and Hinglish**, then Talk to Rumi in your usual mix. Tell me what it wrote and what it answered.
3. For a few days, log from the problem itself: Start, Complete, one answer. And use Log what I did for anything studied elsewhere.

## 8. Next

Step 2 of Version 2, only when the owner says so: the streak on all seven days and Today as "Now". The rules the owner has already decided for steps 2 and 3 are in the [Roadmap](product/ROADMAP.md).
