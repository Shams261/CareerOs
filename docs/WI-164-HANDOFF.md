# WI-164 handoff: the Settings bugs

Date: 2026-12-11. No migration. Branch `fix/wi-164-settings-bugs`, cut from `main` at `84d4c9f` (WI-162 merge C). Not committed.

## 1. Why

The Settings review of 2026-12-10 and 11 (`output/review-9/`: `pm/report.md`, `arch/report.md`, `ux/report.md`, each auditor alone on their own copy; the combined two pages are `output/Silsila-Settings-Audit.pdf`) scored the page 5, 6 and 4 of 10. The switches work; the page says untrue things in places, a timezone save recounts the streak without a word, and it is the one screen not yet redrawn.

The owner decided eight things on 2026-12-11 (all recorded in section 6). This work item is the first half: the places where what the page says and what happens differ. The redraw is WI-165. WI-163 stays the delete of what WI-152 and WI-153 hid.

## 2. The letters, as built

Letters are the PDF's. "Who" names the auditors' findings.

| Letter | Who                  | Cause confirmed in the code                                                                                                                                                                                                      | Fix                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ------ | -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A (H)  | PM-1, ARCH-5, UX-5   | The OAuth callback (`api/calendar/oauth/callback/route.ts`) wrote the connection and dropped no snapshot, while `calendarOverview` and `setupSteps` read through `memo`.                                                         | The callback calls `forgetAll()`. A notice in the address (`?google=connected`, `disconnected`, `removed`, `resolved_*`) is shown only when the connection agrees with it (`calendar/panel.tsx`, ARCH-14).                                                                                                                                                                                                                      |
| B (H)  | PM-3, ARCH-2         | `User.remindOwn` was read only when Rumi set a new reminder; `deliverPending` pushed every waiting one.                                                                                                                          | The owner's rule: off, nothing of the owner's own rings. `deliverPending` (`push/service.ts`) leaves a `REMINDER` of an owner whose switch is off unsent and marks it `inAppOnly`, so it waits in the bell and is never pushed late; one still ahead rings once the switch is on. The row says "Off · 2 waiting, none will ring".                                                                                               |
| D (H)  | ARCH-1               | Every day is counted by the owner's zone as it is now (`streak/service.ts`), so a new zone recounts every past day; `timezoneAction` saved at once and its message was lost with the panel.                                      | The owner's rule: say it before Save. `timezoneAction` answers a different zone with `ZonePreview` (the form's own preview, heading "What this changes"): the time there and whether today changes, what the streak's count, run and best become (`zoneChangeLines` reads the streak in both zones), how far planned clock times shift, that reminder times keep their clock. Confirm saves. Nothing is written by the preview. |
| G (M)  | PM-11, ARCH-6        | "Last sent" was the newest `scheduledFor` of a kind, sent or not.                                                                                                                                                                | `settingsPage` reads the newest `sentAt` (a push that was delivered). A kind never delivered shows no "Last sent".                                                                                                                                                                                                                                                                                                              |
| H (M)  | UX-4                 | After a full load the browser's jump to `#rumi` ran before the groups had their height (eleven loads in eighteen stayed at the top).                                                                                             | `HashScroll` (`settings/hash-scroll.tsx`) scrolls to the element the hash names after the first paint, and once more if the page is still at the top. A panel's id is left to the panel.                                                                                                                                                                                                                                        |
| I (M)  | PM-20, ARCH-11, UX-2 | Name, Timezone, Revision time, Job reminders and Sign out other devices closed or unmounted with their answer.                                                                                                                   | Each form broadcasts (`settings-account`, `settings-reminders`) and a `FeedbackOutlet` under its group shows the sentence. Sign out other devices closes its panel.                                                                                                                                                                                                                                                             |
| J (M)  | ARCH-7, PM-14, UX-11 | The export left out what Settings holds and the streak's bridges; a reminder was a bare "Reminder"; the file was `careeros-export-<UTC date>.json`.                                                                              | `exportOwnerData` adds `practiceOn`, `jobsOn`, the four switches on the user (`remindPlan`, `remindGoal`, `remindWrap`, `remindOwn`), `rumiAsksFirst`, `activeGoalId`, `currentDsaTopicId`, `streakBridges` and a notification's `body`. The file is `silsila-export-<the owner's day>.json`; its `format` field keeps its technical name.                                                                                      |
| L (M)  | ARCH-8, UX-9         | The Revision switch posted the time it was rendered with and the time form posted the switch, so a tab out of date put an old value back. The AI limit's "Other" box was checked by the browser even with another choice picked. | `saveLearningReminder` takes either value and reads the other inside the lock; the switch sends the switch, the form the time. The "Other" amount is a plain text field (the server names the range), and `limitInput` reads plain decimals only ("0x10" and "1e2" were numbers, ARCH-19).                                                                                                                                      |
| N (L)  | ARCH-13              | The evening and the plan reminder said "ek problem" with Practice off.                                                                                                                                                           | `wrapText` and `reminderText` take `practice`; off, they say "ek goal". The job passes `user.practiceOn`.                                                                                                                                                                                                                                                                                                                       |
| S (M)  | UX-8, PM-8           | The zone list was the runtime's, with older spellings only (Asia/Calcutta, Europe/Kiev) and no way to find a city.                                                                                                               | `zoneChoices` offers today's name wherever the runtime can use it (`RENAMED`), and `ZoneField` has "Find a city" above the same select (`zoneMatches`). The stored zone always stays in the list. The first screen uses the same field.                                                                                                                                                                                         |

Copy, where a touched line said an old word: "What Silsila calls you on Home", "Saved. Home greets you as …".

## 3. Left for WI-165 (the redraw), on purpose

These are findings of the same review that the redraw replaces rather than patches:

- C (H) Quiet hours have no row. The owner chose a row with both times editable.
- E (H) The index hides under the sticky header. The redrawn page is short enough to have no index.
- F (M) The "AI" row says "Off" while Rumi answers. The row becomes "Monthly AI limit" and "Quiz me".
- K (M) The setup card's two links. The owner chose to remove the card, Day print and Default curriculum.
- M (M) Nineteen statements a load, 284 KB of HTML with eight closed panels and the zone list.
- P to W: the rows, the one switch, the "Today:" line, the words, the device list's count said three times.

## 4. Known limits, stated plainly

- **A zone change still recounts past days.** The owner chose to be told before saving, not to freeze past days by the zone then in force (that needs a table of zone changes and work in the streak and Progress; it is on the "later" list).
- **Goals already planned keep their instant.** After a change their clock times shift, and a goal near midnight may show under another day on Home than on Goal (ARCH-9). The preview says so; nothing re-files them.
- **A reminder keyed by the local day can ring twice** when the zone changes across midnight (ARCH-15). Not fixed.
- **With Jobs off, an interview goal already on a day still shows on Home** with its company (ARCH-13). It is the owner's planned time; hiding it would change the day's count. Not changed.
- **A waiting reminder whose time passes while "Yours" is off** is in the bell, unread, and is never pushed.
- Real push could not be tested locally by any auditor (no keys). `deliverPending`'s rule is held by a database test with a fake sender.

## 5. Tests

- New `tests/settings-wi164.test.ts` (8, pure): the zone list's names and search, the limit's plain decimals, the reminder words with Practice off, "Last sent".
- New `tests/settings-wi164-database.test.ts` (8): "Yours" off does not push and the row waits in the bell, on again never pushes the passed one and rings the one ahead; the Revision switch and time are saved apart; the export's settings, bridges and reminder words; the zone preview's lines and that it writes nothing.
- New journey in `e2e/journeys.spec.ts`: a zone is found by a city, shown with what it changes and not saved; Name says "Saved. Home greets you as …"; back from the fake Google the Calendar group reads connected with no Connect button and is in view; a typed `?google=connected` is not believed; `/settings#rumi` lands on its group.
- No existing test was changed.

## 6. The owner's decisions of 2026-12-11

1. Redraw Settings fully in Practice's style: a row is a name, one fact and one control; one card a group; the title in the header band; the summary line, the More menu and the index go.
2. Groups in the order Reminders, Rumi, Areas, Look, Google Calendar, You, Data.
3. "Yours" off means nothing rings; the waiting ones stay listed; those still ahead ring once it is on again. (Built here.)
4. A Quiet hours row with both times editable.
5. A timezone change is shown before it is saved, with a list a city can be found in. (Built here.) Freezing past days is later.
6. The "Make Silsila yours" card, Day print and Default curriculum leave Settings.
7. A "Today:" line above Reminders with the day's real times.
8. Built in this session in two work items: these bugs, then the redraw.

Where the auditors disagreed, decided by the combiner: the Keyboard shortcuts row stays as a switch (an off switch is required while single-key shortcuts exist), with the right letters and hidden on a phone; "Categories to sync" goes behind the calendar row's menu; "Text size does nothing on a phone" is by design, so the row is hidden there.

## 7. Found beside the review: WI-162 is not live

All three auditors saw the old menu on the live site. Render's deploys of `14d1aa8`, `e4f4c1c` and `84d4c9f` ended in `failure` (GitHub's deployment statuses); the last `success` is `5e7fdae` of 2026-12-08. `/api/health` kept answering `ok` because the old build answers it and asks only for its own latest migration. The likely cause is that `20261209000000_rumi_agent` is not in production (a bare `pnpm db:deploy` goes to the local `.env` database). CLAUDE.md said "live" for the three merges; it is corrected in this work item.

**Resolved on 2026-12-11:** `prisma migrate status` against production listed `20261209000000_rumi_agent` as not applied. The owner took a backup (`pg_dump` 18 from Homebrew's `libpq`, since the default 16 refuses a 17 server), verified it on the Docker PostgreSQL 17 ("Restore verified.", 41 migrations in the dump), ran `pnpm db:deploy`, and redeployed from Render. Render's deployment of `84d4c9f` is `success` (05:26 UTC), so WI-162's three merges are live since then.

From now on a merge is called live only on Render's `success` for its commit.

## 8. Gates

Run on 2026-12-11 on the branch, on disposable databases only.

- `pnpm lint`: 0 errors (32 warnings, all older, none in a changed file). `tsc --noEmit`, `knip`, `pnpm docs:check`, `prettier --check`: clean.
- `pnpm test:ci` on `silsila_test_wi149`: 215 files, 1,377 tests passed (16 new).
- `pnpm build`: passed.
- `pnpm test:e2e`, `test:e2e:safari`, `test:e2e:firefox`: 35 of 35 in each (one new journey). The first run of the new journey failed in all three on its own selector (the select's label holds its options' text); the page was right, the selector was changed to the select's role.
- In the browser at 1280x800 on a local copy: the zone preview ("39 days counted becomes 43"), the confirm and its "Saved" line, the calendar reading connected with the Calendar group in view after the fake Google, `/settings#rumi` landing on its group, no console error.

Not run: nothing on the personal or production database; no real push.
