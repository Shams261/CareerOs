# WI-153 handoff: any person (four reminders, Practice and Jobs as areas, a first screen)

Date: 2026-12-06. Migration `20261206000000_any_person` (additive: five columns on `User`). Branch `feat/wi-153-any-person`, cut from `main` at `4eb2bbd`. Decision record: [ADR-037](architecture/decisions.md#adr-037--any-person-four-reminders-practice-and-jobs-as-areas-a-first-screen).

## 1. Why

WI-152 gave the app one shape that anyone could follow. Three things still assumed the owner:

- Reminders came in thirteen kinds, and several had no switch.
- Practice and Jobs were always in the menu, the bell and Rumi.
- A new workspace was fixed to Toronto, and every form suggested DSA and job-seeker examples.

On 2026-12-06 the owner chose the four recommended answers: Plan, Goal, Wrap and Revision; an area hidden everywhere when it is off; timezone, Target and first goal on the first screen; and plain examples with the owner's own kinds. Sign-in stays the owner's alone.

## 2. What changed

| Area                  | Before                                                                                                        | Now                                                                                                                                                                                                                                   |
| --------------------- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Reminders             | Thirteen kinds. Rumi's three were one switch. Study nudges were a long panel                                  | Four rows, each with its own On/Off: **Plan**, **Goal** (before, and after a missed start), **Wrap**, **Revision** (with its time). Jobs' follow-up and interview stay, and only while Jobs is on                                     |
| Retired reminders     | Study nudges, the daily review push, the missed check-in, the older before and after reminders, weekly review | Nothing is created or sent for them. Their rows, enum values and models stay                                                                                                                                                          |
| Close the day         | Opened at the daily reminder's time, never before 17:00                                                       | Opens at 21:00, when the wrap comes. The daily reminder no longer sets it. The 17:00 floor is unchanged                                                                                                                               |
| Practice and Jobs     | Always shown                                                                                                  | Settings → **Areas** has two switches. Off hides the area from the menu, the phone bar (Roadmap takes Practice's slot), the command bar, the bell, Home, Rumi, Progress, the weekly review, the setup steps and the reminders         |
| A hidden area's pages | n/a                                                                                                           | `/dsa` and `/jobs` show "Practice is off." and "Turn it on in Settings". No redirect, no 404, nothing deleted; the export and the actions still work                                                                                  |
| Rumi                  | "One software engineer preparing for interviews", with every tool                                             | "One person working towards their own goals". The engineer line and the tools come only with their area. With both areas on, the prompt is byte for byte as before                                                                    |
| First screen          | A welcome, "Your first 3 steps", a routine panel                                                              | One card with three steps: **your timezone** (the browser's, changeable, with Practice and Jobs ticks), **your Target** (optional), **your first goal** (the one primary action)                                                      |
| Timezone              | Fixed to America/Toronto, read-only in Settings                                                               | Changeable on the first screen and in Settings → Account. Validated as an IANA zone. Moves the user and their notification preferences together under the owner lock                                                                  |
| Examples              | "DSA practice", "Backend engineer, product company", "Two Sum"                                                | Everyday examples ("Morning study", "Run a half marathon", "Five maths questions"). DSA and job templates only while their area is on                                                                                                 |
| Kinds                 | A fixed list. Two forms pointed at a list that did not exist                                                  | The owner's own kinds first, then Study, Work, Exercise, Reading, Personal, Other, then DSA and Job search with their areas. One list per page (`activity-categories`). Focus time treats "Work" and WORK as one kind (`categoryKey`) |
| Setup steps           | Six, one of them "Choose your study kinds" in the Study nudges panel                                          | Five. The kinds step is gone because kinds come from use. The application step only shows while Jobs is on                                                                                                                            |
| Weekly summary        | Needed "Rumi writes the lines" under Study nudges                                                             | Needs only an AI provider; it is still written only on the owner's press                                                                                                                                                              |

## 3. Code

- **Schema:** `User.remindPlan`, `remindGoal`, `remindWrap`, `practiceOn`, `jobsOn`, all Boolean, default true. The migration copied `rumiReminders` into the three remind fields; nothing reads `rumiReminders` now. `LATEST_MIGRATION` is `20261206000000_any_person`.
- **Reminders:**
  - `reminders/domain.ts`: `anyMoment`, `momentOn` and `preferenceSends` (which preference kinds may still send, by area).
  - `notifications/service.ts`: the retired branches and the call to `processStudyNudges` are gone.
  - `learning/service.ts` `saveLearningReminder`: writes both revision rows.
  - `close-day/service.ts` `stopTime`: the fixed `STOP_DEFAULT`, 21:00.
  - `notifications/preview.ts`: lists the four, and Jobs' two while Jobs is on.
- **Areas:**
  - `src/features/areas/` holds `domain.ts` (`areasOf`, the menu and phone bar, the hidden reminder kinds, Rumi's "Reads your …" words), `actions.ts` (`areaAction`), `switch.tsx` and `off.tsx`.
  - `src/app/dsa/layout.tsx` and `src/app/jobs/layout.tsx` show the off screen.
  - The flags reach the navigation from the root layout's session user, so there is no new query.
  - `agent/domain.ts` `toolsFor(areas)` filters the tools and never reorders them, so the cached prefix holds until a switch changes.
- **Any person:**
  - `src/lib/zones.ts`: `isIanaZone`, `zoneChoices`, `zoneLabel`.
  - `src/components/zone-field.tsx`.
  - `src/features/account/`: `setTimezone`, `timezoneAction`, `firstScreenAction`. It is its own feature so that settings and today do not import each other.
  - `schedule/kinds.ts`: `kindSuggestions`. `schedule/page-data.ts` `ownKinds`: one memoized query.
  - `schedule/templates.ts` `routineTemplates(areas)`.
  - `today/first-run.tsx`: rewritten.
  - Removed: `first-steps-cookie.ts`, `firstSteps`, `hasLearningFocus`, `hideFirstStepsAction`.
- **Smaller:**
  - `PassedHero` takes `practice`: with Practice off, a problem's goal is done in place.
  - `schedule/domain.ts` `isFocusCategory` compares by `categoryKey`.
  - `agent/summary.ts` `summaryOn` needs only an AI provider.
  - The setup steps lose the kinds step.
  - The privacy page no longer describes Rumi-written reminder lines.

## 4. Hidden, kept for the later delete (with WI-152's list)

- `src/features/nudges/forms.tsx`, the Study nudges form. It is listed in `knip.json`.
- Still in the code but no longer used by any screen or job:
  - `processStudyNudges`. The nudge domain functions. `nudges/actions.ts`.
  - `reviewReminderDue`, `DAILY_REVIEW_TEXT`, `overdueText`, `blockReminderDue`, `weeklyReminderDue`, `saveWeeklyReminder`, `lineStats`. Their tests call them.
- Still running with nothing to do:
  - `writeRumiLines` in the process route. It writes nothing now.
  - `learnNudgeTimes` in the daily job.
  - Today's `NudgeCard`, which shows only today's unread study-nudge rows, so it is empty from the day after the deploy.
- The seed still creates retired preference rows. This is harmless.

## 5. Tests

- **Added:**
  - `tests/rumi-reminders.test.ts` and new cases in `tests/rumi-reminders-database.test.ts`: each moment off by itself; Revision with Practice off; Jobs off; no retired kind created.
  - `tests/areas.test.ts` and `tests/areas-database.test.ts`: navigation, command bar, bell, setup and Rumi per area. A switch changes only the owner's flag.
  - `tests/any-person.test.ts` and `tests/any-person-database.test.ts`: zone validation, kind suggestions, timezone change for this owner only.
  - Focus kinds in `tests/execution-domain.test.ts`.
- **Changed, each for a deliberate change of behaviour:**
  - `rumi-reminders-database`, `nudges-database`, `coach-database`, `execution-database`, `review-database`, `production-database`, `database`: the retired kinds are asserted never to be created.
  - `today-facts`: templates per area.
  - `today-home`: the old first steps are gone.
  - `setup-domain`: five steps.
  - `agent-summary`: off only without a provider.
  - `boundaries`: two entries removed; the list may only shrink.
- **e2e:**
  - The first journey checks the new first screen and saves America/Toronto.
  - "Rumi writes the morning line" became "four reminders in Settings, and no retired study line".
  - The Version 2 switch check uses the Plan row.

## 6. Verification

See the commit's gate run: `prisma format`, lint, typecheck, knip, `test:ci`, build, and e2e in Chromium, WebKit and Firefox. For the migration: a clean `migrate deploy` on a fresh database, and `prisma migrate diff --exit-code` with no drift.

## 7. Owner steps

1. **Before the merge**, with a verified backup: `pnpm db:deploy` on production (`docs/engineering/backup-restore.md`). Render's health check fails the deploy until the migration is applied.
2. **After the deploy:**
   - Settings → Reminders shows Plan, Goal and Wrap as they were, all on.
   - Revision is on only if its rows were on.
   - Close the day now opens at 21:00. If 17:00 suits better, say so.
3. Settings → Areas, if Practice or Jobs is not wanted.

## 8. Left

- A page under a hidden area still runs its own queries when its address is typed (the layout shows the off screen). No link leads there.
- Study categories and quiet hours can no longer be edited, because they were in the Study nudges panel. The stored values or the defaults apply.
- The Google calendar's own timezone does not follow a change. Event times are exact instants either way.
- Rumi's suggested questions on a `/dsa` or `/jobs` page are not filtered by area.
- Deleting what WI-152 and this item hid waits for two weeks of use.
