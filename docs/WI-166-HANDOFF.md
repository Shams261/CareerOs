# WI-166 handoff: the final audit's fixes

Date: 2026-12-12. No migration. Branch `fix/wi-166-final-audit`, cut from `main` at `4d2f06f` plus `1d76ee7` (WI-163 and WI-165 live). Not committed.

## 1. Why

Before daily use the owner asked for one last audit by four independent agents that could not read each other's work: a hacker, two testers and a user with a designer's eye for typography. Then a check by me as a user, and a two-page PDF (`output/Silsila-Final-Audit.pdf`; reports, findings and evidence in `output/review-10/`). Scores: security 9, tester one 6.5, tester two 7, UI and typography 7. Both testers found the same two High findings on their own.

The owner's four answers (2026-12-12):

1. Fix the two High findings and six Medium today. The other Medium findings go in a later work item.
2. Quiet hours: only "Yours" rings; every other reminder waits in the bell, as Settings already said.
3. Typography: one page-title look today; the full type scale later.
4. The cheap security fixes go in too.

## 2. What changed

**Quiet hours hold every reminder except the owner's own (T1-1, T2-1, High).** Until now only the wrap and an interview reminder were held. Plan, Goal, Revision and Job follow-up reached the lock screen at night, while the Settings row from WI-165 promised otherwise.

- Every row the reminder job makes in quiet hours is now `inAppOnly`:
  - `processNotifications`'s `queue` defaults `inAppOnly` to `quiet`;
  - `processRumiReminders` sets `inAppOnly: quiet` on the plan and goal rows.
- `deliverPending` (`push/service.ts`) checks each owner's quiet hours at delivery. Any row that is not `REMINDER` is held there, which also catches rows made just before quiet hours began.

**Home stops a session that crossed midnight (T1-2, T2-2, High).**

- What broke: the running session's block was yesterday's, so the launcher fell back to `stopUnlinkedAction`. That only stops a session with no block, so it refused, and the session kept running.
- `todayPage` now reads the running session's task with its sessions. When that block is not among today's, it adds it to `launcherBlocks`, which only the launcher reads.
- So Stop and Done are the goal's own `ExecutionControls`, the same as Focus.

**Last night's work logged after midnight (T1-4).** In `endedAt` (`quicklog/service.ts`), a time later than now today is read as last night when that was at most six hours ago; otherwise it is refused as before. Six, not twelve: the old test `week-goals-database` ("23:30 at 10:05 is refused") still holds.

**Closing an earlier day (T1-3).**

- `closeTarget(today, day)` sends what is left to today when an earlier day is closed, and to tomorrow when today is closed. The old rule moved Friday's leftovers to Sunday when Friday was closed on Saturday.
- `tomorrowSlot` takes `notBefore` (now), so a goal moved to today never lands on a time already gone.
- The choice reads "Today", and the message says "moved to today".
- `closeDay` refuses a slot more than a quarter hour in the past.

**Home's words (UX-2, UX-5, UX-6, T1-10).**

- The footer's Add a goal is hidden on the finished day as well as the empty one (`DoneHero` has its own).
- "the rest is decided" is gone: the line now reads `1 of 2 goals done.` An interview with no answer was excluded from `passed`, so the old line was not true.
- The open rows under the folded "Earlier · …" line no longer get a second "Earlier" label.

**Settings (T2-8, T2-7).** Both are my own WI-164 and WI-165 work.

- Timezone:
  - `ZoneField` is controlled. A typed city that names exactly one zone chooses it ("Chosen: Asia/Kolkata").
  - `timezoneAction` refuses an unchanged zone in words, so the panel no longer closes in silence.
- The Today line (`ringsToday`) gains three inputs:
  - `jobs`: follow-ups and interview reminders still to be made today. `jobsAndRevisionToday` in `settings/page-data.ts` works them out by the job's own rules (`followUpState`, `interviewWindow`) and dedupe keys (`reminderKey`).
  - `revisionSent`: so a revision whose time has passed still shows as "soon" until today's reminder is made.
  - `quiet`: whatever falls in quiet hours is left out, and the line ends "in quiet hours the rest waits in the bell".

**One week count (T2-5).**

- Home's tile and Goal's heading counted every goal of the week (a choice of 2026-12-05). Progress, Rumi and the reminders count the listed goals (`weekFact`, `weekNumber`, ADR-039), and tests hold that rule ("a goal for one day only is not one of the week's goals").
- Home and Goal now count the listed goals too. A goal for one day only is still shown under its day on Goal; it is that day's goal, not the week's.

**Job steps on Home and Goal (T2-6).** `dayJobSteps` now uses the same rule as Jobs' "Your move" (`applicationMove`): a step whose owner is not set counts as the owner's, and a step of theirs that is late is the owner's to follow up.

**One page title (UX-3).**

- `PAGE_TITLE` and `PAGE_TITLE_LONG` in `src/components/bar-title.ts`: Cormorant 32/600, 28 on a phone.
- Practice, Progress, Roadmap, Jobs, Settings, the problem page and the application already drew this by hand; they now use the constants.
- Goal, the lesson page, Focus's title and Home's greeting now have it too.

**One 24-hour time field (UX-1).**

- `TimeField` (`src/components/time-field.tsx`) is a text input with a pattern, `inputMode="numeric"`, a colon put in while typing, and a tidy on blur and on Enter ("930" → "09:30").
- The rules live in `src/lib/time-input.ts` (`tidyTime`, `typedTime`, `TIME_PATTERN`).
- Every `type="time"` in twelve files is replaced. Forms post the same `HH:MM`, so the server is unchanged.
- `ActionForm` refuses a bad time with "<name>: use 24-hour time, such as 14:30."
- The dead `input[type='time']` rule left `globals.css`. `QuickBlockFields`' unused `clock24` prop is gone.

**Security (SEC-2 to SEC-5).**

- SEC-2: `authErrorMessage` and `calendarErrorMessage` look a code up with `Object.hasOwn`, so `?error=constructor` and similar names fall back to the generic words.
- SEC-3: the one-use cookies are deleted with the path they were set on (`LOGIN_COOKIE_PATH`, `OAUTH_COOKIE_PATH`).
- SEC-5, a NUL byte:
  - `failure()` answers PostgreSQL's 22021 with `NUL_WORDS` (`isNulRefusal` in `src/lib/action-error.ts`).
  - Pages read address ids through `addressId` and search text through `withoutNul` (`src/lib/validation.ts`).
  - `src/proxy.ts` answers 404 to any address containing `%00`.
  - `keepCardAction` refuses bad JSON in words.
  - `saveExcludedCategories` refuses with no connection.
- SEC-4 (part): the `restore-session` Undo kind is gone; no screen issued it. Two tests that restored with it now assert the refusal.

## 3. Not done (for the next work item, on the owner's word)

- T2-3: Rumi's Stop never stopped in four tries (suspected: separate module instances of `stops.ts`).
- T1-5: Home's Move on a roadmap goal leaves it on the old day.
- T1-6: a stale tab reverses Carry and Drop (`week/service.ts`).
- T1-7: a paused goal holds the top of Home while another is on.
- T1-8: Start and Mark complete act on the same pattern in every phase.
- T1-9 and T2-11: no Undo on Goal's Remove or on a job step's Done.
- T2-4: the funnel counts an Offer that was undone.
- T2-10: Rumi's card words.
- The rest of SEC-4 (single-use Undo) and SEC-6 (roadmap links).
- The full type scale (UX-4, UX-7, UX-8, UX-10).
- The Low findings in `output/review-10/*/findings.json`.
- `/api/rumi/ask` now meets a NUL only through the proxy guard, not in its own words.
- `deleteSession` (`deletes/service.ts`) is reached only by tests now.

## 4. Tests

- New `tests/final-audit-wi166.test.ts` (9): `endedAt`, `closeTarget`, `tomorrowSlot` with a floor, `closedMessage`, `ringsToday` with Jobs, the catch-up and quiet hours, and `dayJobSteps`.
- New `tests/final-audit-wi166-database.test.ts` (2): a follow-up made at 23:10 is in-app only while one made at 10:00 is not, and delivery at 23:30 holds a goal row but pushes the owner's own.
- New `tests/time-field.test.ts` (35), including a scan that fails if a `type="time"` comes back.
- New `tests/security-wi166.test.ts` (16).
- Changed:
  - `tests/roadmap-wi158.test.ts`: asserts the `TimeField`.
  - `deletes-database` and `today-security`: `restore-session` is refused.
  - `e2e/journeys.spec.ts`: the typed city is chosen.

## 5. Gates

Lint: 0 errors; the 23 warnings were there before. Typecheck, knip and `test:ci` (211 files, 1,321 tests, on `silsila_test_wi149`) pass; the build and the three journeys are in section 6.

## 6. Owner steps

- No migration. Merge after CI, then check Render's deploy `success` for the merge commit.
- Tomorrow, before use: a Target, three to five goals for this week and a routine (the live workspace is empty, so nothing would ring); the name in Settings → You.
- On the Android phone: one reminder on the lock screen by day, none at night except your own; Talk in Hinglish.
