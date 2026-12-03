# WI-150 handoff: Version 2, steps 2 to 6

Date: 2026-12-02. The owner asked for the rest of Version 2 in one work item: the streak and Today's "Now", Rumi's reminders, a smaller Practice, Rumi as a coach, and Progress. Decisions: [ADR-035](architecture/decisions.md#adr-035--version-2-a-streak-by-the-owners-rule-reminders-before-and-after-and-progress). Migration: `20261203000000_v2_streak`.

Built and verified locally on branch `feat/wi-150-v2`, which starts from `feat/wi-149-quick-log` (WI-149 was pushed and not yet merged when this was written). Nothing here is committed, pushed, deployed or changed in production.

## 1. What the owner sees

**The streak**

- A day counts with 25 minutes of recorded focus or one problem or lesson logged, on all seven days.
- A chip beside the logo on every page: the days in a row, filled once today counts. It opens Progress.
- On Today, one card: "Day 6", the week's seven dots, "2 of 5 sessions this week", the saved points, and what today still needs ("Today is open: 12 of 25 min, or log one problem or lesson").
- A day without work ends the run. The next day Today says it once: "Your 6 days in a row ended on Tue 1 Dec." With a saved point: do today's work, choose a reason, **Bring it back · 1 point**. Or **Start again from today**. After two empty days there is nothing to bring back.
- Points: one at the start, one more for every seven days that count, two at most.

**Today**

- A new order: the title and the day's facts, the streak, then **Now** (the block that is on or next with its one action), then the next thing in Practice with a length and Start, then the plan beside Needs attention.
- The greeting and quotation band is off until you turn it on (Settings → Appearance → Daily line).
- **Needs attention is three lines at most.** A reminder older than a day leaves it by itself, a "starts soon" reminder leaves after an hour, and several reminders read as one line ("4 reminders") that Mark read clears together. The rest opens with View all.
- **Restart**, after seven days without a day that counts: one button lets go of the old blocks nobody decided and marks the old reminders read. Nothing you recorded changes.

**Rumi's reminders** (Settings → Reminders → Rumi's reminders; on for you after the migration)

| When                                                          | What it says (inbox)                                                                                     |
| ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| An hour before the day's first block                          | "Aaj ka plan: 09:00 DSA practice · 14:00 System design. Pehla block 09:00 par hai…" + streak + quotation |
| Thirty minutes before each block                              | "DSA practice 09:00 par shuru hoga, 30 minute mein. Jagah par baith jao aur Start dabao." + the same     |
| Ten minutes after a start with nothing begun (within an hour) | "DSA practice 09:00 par shuru hona tha. 12 minute nikal gaye… Abhi Start dabao." + the same              |

- The lock screen shows times, the streak and the quotation, never a block's name.
- Nothing is called out while a session runs, or on a rest day or a closed day.
- While the switch is on, the older reminders for the same moments (the 15-minute block reminder, the morning line, the block-start nudge) stay quiet.
- Google Calendar shows its own popup thirty minutes before an event Silsila writes.
- **An evening wrap** from 21:00, once: what today recorded, whether the day counts (or what closes it before midnight), and tomorrow's first block. On a Sunday it adds the week against your commitment.

**Practice**

- One Next strip with Start; the Next button left the header.
- One facts line: solved independently, lessons done, due for revision. The week's counts moved to Progress.
- Due today is one line with **Revise now** and "See all".
- Only the pattern you are on is open. Technique tags show only on a problem you have tried.
- Search and filter open from one link (open by themselves while a filter is on).

**Rumi**

- Opens with one line: "Day 6, today still open (12 of 25 min). 2 of 5 sessions this week. 1 of 2 points saved."
- Four things to ask on Today and elsewhere: What should I start with now? · I did some work. Log it for me. · Plan tomorrow for me · Wrap up my week.
- Knows the streak in every answer and coaches from it. Never makes the same goal twice (same words, or another goal for the same date).

**Progress** (new, `/progress`)

- The streak and the bridge, the week's commitment with your own number (1 to 14), this week's counts (solved on your own, attempts, lessons done, time recorded), your bests (days in a row, sessions in one week, longest session) and the season's grid.
- In the menu it takes Weekly review's place; Weekly review opens from Progress. On a phone the bar is Today, Practice, Roadmap, Progress; Plan, Jobs, Settings and Rumi are under More.

## 2. Changed files

- **Schema:** `prisma/schema.prisma`, `prisma/migrations/20261203000000_v2_streak/` (`User.weeklyTarget` default 5, `User.rumiReminders` default false and set true for existing rows, table `StreakRepair`, `AiUsage.failure`), `src/server/health.ts` (`LATEST_MIGRATION`).
- **New, `src/features/streak/`:** `domain.ts` (`streakState`, `streakFacts`, `counts`), `service.ts` (`streakFor`, `bridgeStreak`, `setWeeklyTarget`), `restart.ts` (`restart`), `actions.ts`, `chip.tsx`, `card.tsx`, `dots.tsx`, `bridge-form.tsx`, `target-form.tsx`, `cookie.ts`; `src/app/progress/page.tsx`.
- **New, `src/features/reminders/`:** `domain.ts` (`remindersDue`, `reminderText`, `wrapText`), `service.ts` (`processRumiReminders`), `actions.ts`, `toggle.tsx`.
- **Reminder job and push:** `src/features/notifications/service.ts`, `src/features/push/domain.ts` (`rumiPushText`), `src/features/calendar/{domain,google}.ts` (the popup), `src/features/settings/sections/reminders.tsx`.
- **Today and the shell:** `src/app/today/page.tsx` (the new order), `src/features/today/now-next.tsx`, `src/features/today/attention.tsx` and `reads.ts` (the inbox), `src/features/today/daily-line-card.tsx` (off by default), `src/features/ai/service.ts` and `src/features/agent/lines.ts` (the failure code), `src/app/layout.tsx` (the chip, Rumi's brief), `src/components/navigation.tsx`, `src/features/command/domain.ts` (Progress as a place).
- **Practice:** `src/app/dsa/page.tsx`, `src/features/dsa/pattern-groups.tsx`, `src/features/dsa/page-data.ts` (`practiceNext`; `practiceFacts` removed), `src/app/app.css` (two unused rules removed).
- **Rumi:** `src/features/agent/domain.ts` (persona, the streak line), `service.ts`, `chat.tsx`, `drawer.tsx`, `page-domain.ts`, `requests.ts` (one goal per date), `src/app/rumi/page.tsx`.
- **Tests:** `tests/streak-domain.test.ts`, `tests/streak-database.test.ts`, `tests/rumi-reminders.test.ts`, `tests/rumi-reminders-database.test.ts` (new); `tests/agent-domain.test.ts`, `tests/agent-cards.test.ts`, `tests/agent-memory-domain.test.ts`, `tests/calendar-sync.test.ts`, `tests/coach-database.test.ts`; `e2e/journeys.spec.ts` (one new journey, Progress in the every-page check).
- **Docs:** ADR-035, CHANGELOG, CLAUDE.md, `docs/architecture/features.md`, `docs/product/ROADMAP.md`, `docs/README.md`; `docs/WI-140-HANDOFF.md` leaves (last ten).

## 3. Rules kept, and rules changed

- Kept: planned and actual time are separate rows; attempts are append-only; every id is read under the owner's; the reminder job runs inside the owner lock and never repeats a row (one key per day, or per block and start time); a push names no block, company or note; migrations are expand-only.
- Changed by ADR-035, the owner's decision: "no streaks" (ADR-027) and "never guilt" give way to one streak and a run's end said once; the lock screen may show times and the streak for Rumi's reminders; Weekly review left the menu.
- Four existing tests changed with those rules, none weakened elsewhere (the fourth: the line statistics now also carry the failure code): the persona test now expects "never invent a streak or a score" and "never shame" where it expected "never count streaks or scores"; the calendar patch test expects the popup; the every-page journey also opens Progress.

## 4. Verification

| Check                      | Result                                                                                                                                                                                                                                     |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Streak rules (pure)        | counts by minutes or by a logged thing on any weekday; today open keeps the run; a gap ends it and is offered only the day after; a bridge needs today counted and a point, and spends it; a point every seven days, two at most; the dots |
| Streak from the records    | sessions, attempts and completed items by the owner's own day (an item done at 23:30 counts for that day); another owner's records never read; the bridge refused without a gap, before today counts, and without a point; target 1 to 14  |
| Reminders (pure)           | the three moments and their windows; nothing for a started, done, skipped or cancelled block; nothing called out while a session runs; silent on a rest or closed day; the inbox text names blocks and the push line does not              |
| Reminders in the job       | plan, then the coming block, once each across repeated runs; the older "starts in N minutes" stays quiet; a passed start is called out once; a block started late is not; a moved block is reminded again; off in a new workspace          |
| Push, calendar, Rumi       | a push reads Rumi's line only from a marked row (capped at 300); an event and its patch carry the popup; the prompt gets the streak last and only when given; the same goal is refused in other words or for the same date                 |
| Migration                  | clean deploy on a new database; upgrade from the previous migration with a row present (`weeklyTarget` 5, `rumiReminders` true for the existing owner, false for a new one); no drift; the seed runs twice                                 |
| Browser journey (new)      | the streak card and its dots, Now's Start, the chip to Progress, the commitment changed to 4, Weekly review linked from Progress, the reminders switch, Practice's Next strip and filter link, Rumi's opening line; axe and 375 px         |
| Browser journeys           | 25 of 25 in Chromium, in WebKit (Safari's engine) and in Firefox, with axe and the every-page check                                                                                                                                        |
| Full gate                  | prisma format, lint, typecheck and knip clean; `test:ci` 171 files, 963 tests; build; docs check; `git diff --check`; nothing under `src/` or `scripts/` imports from `tests/`                                                             |
| By eye, 1440 px and 390 px | Today, Progress, Practice, Rumi and Settings: no console error, no sideways scroll                                                                                                                                                         |

## 5. Not built, and known limits

The owner asked why the first pass left things out; they were then built in this work item (the new Today order, the three-line inbox, the evening wrap and the Sunday week, the restart, a reason kept for every failed AI call). What is still not done, and why:

- **Why Rumi's own daily line fails is still unknown.** The audit found 102 of 104 calls failing, and no reason was ever stored. Now each failed AI call keeps a short code (`AiUsage.failure`: "HTTP 404", "rule number", "CutOff", "TimeoutError") and Settings → Study nudges names the most common one. One real cause was fixed on the way: a line that used the day's date or the clock was refused as an invented number. After a few days of use the code in Settings says what to fix. The new reminders do not depend on this: they are templates.
- **"Rumi knows" being empty is the same story**: its calls now keep their reason too. Not fixed blind.
- **Learn and the Weekly review's three steps were not deleted.** Neither is in the menu (Learn since WI-012, Weekly review since this work item; it opens from Progress). Deleting them means dropping tables with the owner's data and breaking links from roadmap items; that is a decision of its own. Jobs stays in the menu: the search is active.
- **Today is reordered, not redrawn from nothing:** the plan's rows and the launcher's card are the existing ones.
- **Fewer doors into Rumi** (the audit counted fourteen) is not done.
- **Not checked on a device:** a reminder arriving on the Android lock screen, the popup in Google Calendar's own app, voice.
- An existing Google event gets the popup only when its block next changes.
- Reminders cover every block of the day, not only study blocks, and can be several a day. One switch turns all of them off.
- The reminders' Hinglish is fixed text; tell me the lines that read wrong and I will change them.
- "0 of 5 sessions" counts sessions of five minutes or more; a one-tap attempt with no time logged counts for the day and not for the week's sessions.
- A restart has no Undo: a block it let go can be reopened from its own row.

## 6. Owner steps

In this order. The migration goes first: the deploy's health check expects it.

1. Backup, verified (the URL in single quotes; PostgreSQL 17 for the check):

   ```sh
   DATABASE_URL="$PROD_URL" DATABASE_SSL=no-verify pnpm db:backup
   RESTORE_VERIFY_SERVER_URL=postgresql://careeros:careeros@127.0.0.1:5433/careeros pnpm db:restore:verify <the file it names>
   ```

2. Apply the migration (adds two columns and one table; changes no existing data except turning Rumi's reminders on for you):

   ```sh
   DATABASE_URL="$PROD_URL" DATABASE_SSL=no-verify pnpm db:deploy
   ```

3. Merge WI-149 first if it is not merged, then commit this branch, push, wait for green CI, merge, deploy.
4. On the Android phone: wait for a reminder before a block and read it on the lock screen; check Settings → Reminders shows Rumi's reminders On.
5. Use it for a week. Note what is too loud, and which lines read wrong.

**To go back:** turn the switch off in Settings (the older reminders return). The columns and the table can stay. Redeploying the previous build after the migration would fail its health check, which expects the earlier migration; ask before doing that.
