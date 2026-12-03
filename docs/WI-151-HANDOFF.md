# WI-151 handoff: eight fixes from using Silsila as its user

Date: 2026-12-03. No migration. Branch `fix/wi-151-user-audit`. When this was written nothing was committed, pushed or deployed.

## 1. Why

On 2026-12-03 the owner asked for Silsila to be used the way a user would, on the live site in the owner's own browser, with mock data, and then audited. That walk found eight defects and several product gaps. This item fixes the eight defects. The gaps are in section 6.

## 2. What changed

| #   | Before                                                                                                                                                                                     | Now                                                                                                                                            | Where                                                                                               |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| 1   | At 13:36 Today showed "07:30-09:00 DSA practice started 15 minutes ago ... 75 minutes of it are left" with Start: the card printed the reminder's stored text for as long as it was unread | The card is not shown once its block is gone, has ended, was decided or has a session; while the block is on, its minutes are counted from now | `blockNudgeOver` in `src/features/nudges/domain.ts`, used in `src/features/today/page-data.ts`      |
| 2   | After Restart the offer ("17 days since ... Restart from today") stayed until the day counted                                                                                              | Restart sets the `silsila-restarted` cookie to the owner's day; that day the card says "Restarted today." instead                              | `src/features/streak/{actions,card,cookie,restart}.ts(x)`                                           |
| 3   | A row with "Recorded · Needs update" and its two actions took the whole row; the title broke into one letter per line                                                                      | The title column has a minimum width and the row's side wraps                                                                                  | `.agenda-row`, `.agenda.is-compact .agenda-row` and `.agenda-side` in `src/app/app.css`             |
| 4   | "Today so far: 2 sessions" beside "1 of 5 sessions this week" with no reason given                                                                                                         | Progress says "A session counts from 5 minutes." (`SESSION_MINUTES`)                                                                           | `src/app/progress/page.tsx`, `src/features/streak/service.ts`                                       |
| 5   | On a phone the header cut the date to "T..." and wrapped Close the day                                                                                                                     | The header button is hidden on a phone; Close the day is in More there (and on the card below, as before)                                      | `src/features/today/header.tsx`                                                                     |
| 6   | The streak card streamed in after the page and pushed everything down                                                                                                                      | Its Suspense fallback is an empty card of the same height                                                                                      | `src/app/today/page.tsx`                                                                            |
| 7   | Log time on a planned block left it "Needs update"; Mark done was a second press                                                                                                           | "Save time and mark done" beside "Save time" on a planned block (`done=1`; the block is completed in the same transaction)                     | `src/features/schedule/{forms.tsx,actions.ts}`, `logSession` in `src/features/execution/service.ts` |
| 8   | The sign-in page said Google may show a notice "while Silsila is in testing"                                                                                                               | The sentence is removed (the Google app is In production since 2026-10-24)                                                                     | `src/app/login/page.tsx`                                                                            |

Rules kept: nothing completes by itself (7 is the owner's press); a reminder row is not changed or marked read by being hidden (1); Restart writes nothing new to the database (2 is a cookie for this browser).

## 3. Verification

| Check                              | Result                                                                                                                                                                                          |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tests/coach-domain.test.ts`       | a block-start nudge is over once its block ended, was decided, has a session or is gone                                                                                                         |
| `tests/execution-database.test.ts` | Save time leaves a planned block planned; with `done` it is completed with its one session                                                                                                      |
| `tests/streak-database.test.ts`    | Restart returns the day it was pressed                                                                                                                                                          |
| `test:ci`                          | 171 files, 965 tests                                                                                                                                                                            |
| Journeys                           | 25 of 25 in Chromium, WebKit and Firefox                                                                                                                                                        |
| Lint, typecheck, knip, build       | clean                                                                                                                                                                                           |
| By eye, local, 1306 px and 390 px  | the row with "Recorded · Needs update" reads on two lines with its title whole; the Log time panel shows both buttons; the phone header shows "Thu 3 Dec"; no sideways scroll, no console error |

Not checked: the installed app on the Android phone; the Restart line and the nudge card were not looked at in a browser (they are covered by the tests above and by reading the code).

## 4. Mock data made on production during the walk, and what is left

Removed through the app: the application "UAT Acme Corp" with its interview, the Rumi conversation, the Two Sum block with its 2 minutes, and today's 07:30 DSA practice block with the 45 minutes logged on it (a session cannot be removed alone, so the block of 2026-12-03 was deleted).

Left, because the app has no way to remove it:

- one attempt on Two Sum (2026-12-03, Okay, with hints). It is why 2026-12-03 counts for the streak and why Two Sum has revision dates.
- Restart was pressed: 22 old undecided blocks are "Let go" and 98 old reminders are read.

## 5. Found on the way, not changed

- `pnpm test` without `TEST_DATABASE_URL` fails 58 database test files at import ("Invalid URL": `createPgAdapter(url!)` runs inside a skipped `describe`). `pnpm test:ci` is unaffected. CLAUDE.md says those tests are skipped.
- `deleteSession` in `src/features/deletes/service.ts` has no caller on any screen.
- Jobs: the "Interviews next" card's text runs under Rumi's picture at about 1300 px.

## 6. Product gaps from the walk (not built)

1. Today does not say what to study next once the plan's blocks are past; the next problem is only on Practice.
2. "Log what I did" only records time ending now, at least 25 minutes, and is refused right after a session; work done earlier in the day cannot be logged without a block. It sits inside More.
3. Nothing helps choose what to leave out: 412 roadmap items and 218 problems against a goal four weeks away. The owner's answer of 2026-12-03 is a week's list: a few chosen topics, counted down each morning ("1 of 5 done, 4 left, 6 days"). Three questions are open: what can be chosen, what happens to "5 sessions this week", and whether the week is Monday to Sunday.
4. A day counts for the streak with a two-minute session and one tap.
5. Coming back after a gap shows every overdue thing at once.
6. Four goals, two of them near duplicates; Today shows the nearest date, which is an expired one.
7. Practice opened on Advanced with a Hard problem as Next while Essentials is at 1 of 133.

## 7. Owner steps

No migration. Commit, push the branch, green CI, merge.
