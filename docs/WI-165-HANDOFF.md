# WI-165 handoff: the Settings redraw

Date: 2026-12-11. No migration. ADR-043. Branch `feat/wi-165-settings`, cut from `main` at `9a76b54` (WI-164 merged and deployed). Merged on 2026-12-11 as `a65ebd1`; Render's deploy `success`.

## 1. Why

The Settings review of 2026-12-10 and 11 (`output/review-9/`, the two pages in `output/Silsila-Settings-Audit.pdf`) found the one screen that had not been redrawn. WI-164 fixed the places where the page said one thing and did another. This is the second half: the owner's eight decisions of 2026-12-11 (WI-164's handoff, section 6, in git history since WI-174), built to the UI auditor's mock-up (`output/review-9/ux/mock-1280.html`, `mock-390.html`).

## 2. The decisions, as built

| Decision                        | Built                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1 Rows like Practice's          | `SettingsGroup` and `Row` (`src/components/settings-rows.tsx`): a small heading with a teal rule over one white card; a row is a name (232px), one fact, one control, 54px. The title is in the header's band (`BAR_TITLE`). The summary line, the More menu (`UtilityMenu`), the index (`SettingsIndex`) and the head are deleted. On a phone the name stands over its fact with the control beside them; a choice of three takes its own line. |
| 2 The order                     | Reminders, Rumi, Areas, Look, Google Calendar, You, Data. The anchors keep their ids (`#reminders`, `#rumi`, `#areas`, `#appearance`, `#calendar`, `#account`, `#data`); the calendar's is `#calendar` now (`#google-heading` is gone, and the OAuth return and the calendar's redirects point at it).                                                                                                                                           |
| 3 "Yours" off                   | Built in WI-164. The row's fact says "Off: none of yours rings".                                                                                                                                                                                                                                                                                                                                                                                 |
| 4 Quiet hours                   | A row, "22:00 to 07:30 · only your own reminders ring; the rest wait in the bell", and a panel with From and To (`quietHoursAction`, under the owner lock, on `StudyNudgeSetting.quietStart`/`quietEnd`, the fields the reminder job reads). The same time twice is refused; a window may pass midnight.                                                                                                                                         |
| 5 The timezone                  | Built in WI-164. The row's fact is the zone and the time there now.                                                                                                                                                                                                                                                                                                                                                                              |
| 6 Three things leave            | The "Make Silsila yours" card (`sections/setup.tsx`), the Day print row and the Default curriculum row and panel are gone from the page.                                                                                                                                                                                                                                                                                                         |
| 7 What rings today              | The Reminders group's first row, from `ringsToday` (`settings/domain.ts`): the plan an hour before the first goal, each goal thirty minutes before its start (three listed, then "and N more"), Revision at its time "if something is due", the wrap at 21:00 "if something is left", and the owner's own at their minute. What has passed or is switched off is left out; with nothing left it says "Nothing more rings today".                 |
| 8 Built here, in two work items | WI-164, then this.                                                                                                                                                                                                                                                                                                                                                                                                                               |

## 3. One switch, one rule for saving

- Every on/off is `role="switch"`. One base rule in `globals.css` draws a tick box and a button alike (the knob is a gradient, so no engine needs a pseudo-element on an input; off is a stone that stands 3:1 off its card in both themes).
- `SwitchButton` (`components/ui/switch.tsx`) is a form's submit button. `ReminderToggle`, `RevisionToggle` and `AreaSwitch` use it; `MemoryToggle` (`label`), `ShortcutsToggle` and `DailyLineToggle` (`asSwitch`) render a tick box with the role.
- A switch that worked says nothing (`ActionForm`'s `quiet`); a refusal is a toast. The Areas switch no longer saves on an arrow key or drops focus (it was a pair of radios).
- What is typed opens in a panel with Save, and the group's outlet says what was saved (WI-164's `settings-account`, `settings-reminders`; `settings-calendar` for Sync now).
- A choice of two or three is the existing pill (`SEGMENTS`): Theme, Text size, How Rumi speaks, the round button (Off, Left, Right).

## 4. The rows

- **Reminders:** Today · This device (`PushControls` as one row: its state or the last answer, Turn on, or Send a test and Turn off) · Plan · Goal · Wrap · Revision (its time a link) · Yours · Quiet hours · Job follow-up and Interview while Jobs is on (each with its own switch; the time and the lead are links to one panel). The group's fact is the device count and the last delivery.
- **Rumi:** Ask before changing anything · How Rumi speaks · Rumi knows (Open) · Talk to Rumi (Change) · Round button · Monthly AI limit (Change; says "reached" when it is) · Quiz me. The limit's row shows even when AI is not set up or is blocked, with that as its fact.
- **Areas:** Practice · Jobs. Off reads "Hidden everywhere · nothing is deleted".
- **Look** ("Kept for this browser"): Theme · Text size · Quotation on Home · Keyboard shortcuts. Text size and Keyboard shortcuts are not shown on a phone.
- **Google Calendar:** one row. Not connected: Connect. Connected: the account, when it last synced and what is waiting or wrong, Sync now, and ⋯ with What to sync and Disconnect. Conflicts stay under the card.
- **You:** Name · Timezone · Signed in (Devices) · Sign out (a phone only, where the sidebar is not shown).
- **Data:** Download my data · Needs attention (only when the system needs the owner).

Jobs' two reminders are saved a value at a time: `saveJobReminders` takes any of its four values and reads the rest inside the lock, as Revision's does since WI-164.

## 5. Measured (local copy, 1280x800 unless said)

- Height: 4,089px before (5.1 screens), 2,317px with the first build of the redraw and less after the choice rows were fixed; every reminder row is above the fold.
- Rows: 54px; a row whose fact wraps is taller by a line.
- A phone (375x812): no sideways scroll.

## 6. Deleted and kept

- Deleted: `settings/sections/head.tsx`, `sections/setup.tsx`, `settings/index-nav.tsx`, `components/utility-menu.tsx`, `settingsSummary`, `reminderContext`, `aiContext`, `curriculumSummary`, `RumiButtonContext`, the head looks `TODAY_HEAD`, `TODAY_HEAD_ROW`, `TODAY_TITLE`, `AGENDA_HEAD`, `AGENDA_HEADING`.
- Kept without a caller, for WI-163: `restoreCurriculumAction` (listed in `knip.json`), the `setup/` feature (its tests still read it), `dayPrintAction` where another page uses it.
- `tests/settings-domain.test.ts` held the summary line's and the row line's cases; they left with the functions, and the file now holds `ringsToday` and `leadWords`.

## 7. Left, and questions for the owner

- **In-row editing.** The mock-up edits a time inside its row. Built: the time is a link that opens the existing panel. The rule the owner chose (what is typed needs Save) holds; the panel is one press more.
- **"Restore default curriculum" has no button.** Roadmap and Practice add the ready roadmaps; bringing back an archived default or a hidden default problem has no screen now. Say if it should return on Roadmap.
- **On a phone Rumi's round button passes over the switch column** while the page scrolls, as it does over Home's Done buttons.
- Still not built, from the review: a device list with per-device removal, a reminder language, delete-my-data and import, a privacy link, the page's nineteen statements a load (two reads were removed and two added).
- The limits WI-164's handoff states (a zone change recounts past days; planned goals keep their instant) are unchanged.

## 8. Tests

- `tests/settings-domain.test.ts` (5): what rings today (the leads, what is off or passed, nothing left, more than three goals) and an interview lead's words.
- New `tests/settings-wi165-database.test.ts` (2): a job reminder's switch keeps its time and its time keeps its switch; the lead's range.
- `e2e/journeys.spec.ts`: the Settings steps of seven journeys follow the new rows (a switch is read by `aria-checked`, panels open by their buttons' names, Disconnect is in ⋯), and the reminders journey also changes the quiet hours and puts them back.

## 9. Gates

Run on 2026-12-11 on the branch, on disposable databases only.

- `pnpm lint`: 0 errors (26 warnings, all older). `tsc --noEmit`, `knip`, `pnpm docs:check`, `prettier --check`, `git diff --check`: clean.
- `pnpm test:ci` on `silsila_test_wi149`: 216 files, 1,382 tests passed. One run before it failed in `tests/boundaries.test.ts` (push and settings depended on each other through the row component); the rows moved to `src/components/` and it passed.
- `pnpm build`: passed.
- `pnpm test:e2e`, `test:e2e:safari`, `test:e2e:firefox`: 35 of 35 in each. The first run stopped in all three at the new Quiet hours step on its own selector (the "Yours" row names quiet hours too); the page was right and the selector now reads the row's own fact.
- In the browser on a local copy at 1280x800 and 375x812: the rows at 54px, every reminder above the fold, no sideways scroll on a phone, no console error.

Not run: nothing on the personal or production database; no real push.
