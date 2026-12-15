# WI-178 handoff: using it: speed, two goals, a shorter form, 12-hour times

Branch `feat/wi-178-use-fixes`, 2026-12-14. Migration `20261214000000_short_goal`, applied to production by the owner on 2026-12-14 before the merge. **Live:** merged as `115ad50`, Render's deploy `success`.

## 1. The owner's asks (first day of use, 2026-12-14)

Seven things, audited first, then fixed in one work item, the same day:

1. Pages load late.
2. Home's Target becomes two goals, long-term and short-term, two at a time.
3. Home's Add a goal asks too much: no how many, of what or kind.
4. Times in 12-hour, not 24 ("24 is confusing").
5. On Goal, adding says "Add to the week's goals", and Next to study's many chips go.
6. A routine's days read as days on Goal: "Fri 18 Dec" with its goals under it.
7. The owner's screenshot: a goal's ⋯ menu on a day with one goal was cut off at the card's top.

The owner's two answers:

- **The migration:** yes. The owner applies it to production before the merge.
- **The time format:** "9:00 AM".

## 2. The audit and what changed

**1. Speed.**

- Public pages answered in 60 to 140 ms, and the server stays awake (cron every minute).
- On Home and Goal, every view sent the Weekly and Daily Express's whole picture from the server, 750 to 930 SVG nodes, in its page data: 136 KB (Home) and 144 KB (Goal) per navigation, on Render's 0.1 CPU.
- `ExpressView` and `DayTrail` now draw their scenes in the browser. The scene code is in the client bundle (about 7 KB more, cached), and the page data no longer carries the picture.
- Goal no longer reads the roadmaps and Practice for Next to study. `roadmapList` and `practiceNext` are gone from the page; `practiceNext` and `WeekSuggestions` are deleted.
- Measured locally:

  | Page | Page data   | HTML         |
  | ---- | ----------- | ------------ |
  | Home | 136 → 51 KB | 338 → 188 KB |
  | Goal | 144 → 70 KB | 366 → 237 KB |

**2. Two goals.**

- **The column:** `User.shortGoalId`, a relation `ShortTarget` to `Goal`, on delete set null. It is expand-only.
- **Reading them:** `targets()` returns `short` (an active goal only). `lead`, the long-term goal, is chosen from the other goals, so the short one is never the long one.
- **Saving them:** `saveHorizonGoal` (in `roadmap/service.ts`, which owns `saveGoalIn`; goals → roadmap would have been a new mutual import) saves the goal. A new one becomes that horizon's goal (`activeGoalId` or `shortGoalId`). `goalAction` takes `horizon`.
- **On screen:**
  - Home shows "Long-term" and "Short-term", each opening its own panel (`GoalPanel`, `ShortGoalPanel`).
  - Goal shows both lines (`TargetLine`) with Edit.
  - The Targets panel is "Long-term goals" and leaves the short one out.
- **Elsewhere:** the export carries `shortGoalId`, and Start fresh clears it.

**3. Home's Add a goal** has no More: no how many, of what or kind.

- The goal, its time, its length and "One of this week's goals" stay.
- A count is Goal's: its add box keeps "Add a time or a count (optional)".
- A goal with no kind is still Rumi's to read and move (`goalVisible`: an `OTHER` goal the owner added).

**4. 12-hour times.**

- On screen through `clockTime` (lib/time, "h:mm a") and `clockOf` (lib/time-input, from "HH:MM"):
  - Home, Goal, Focus, Jobs, the bell, the command bar, Close the day and Settings;
  - Rumi's cards, receipts and History;
  - the Hinglish reminders and the interview reminder;
  - the routines, quiet hours and the timezone preview.
- `hhmm` stays 24-hour for data:
  - form values;
  - comparisons (Close the week's 17:00, quiet hours, prep);
  - everything Rumi is sent.
- `TimeField` shows "9:30 AM" and reads "9:30 pm", "930p", "9 pm" and "21:30".
  - It is uncontrolled, so drafts and a reset still work.
  - A time it cannot read is refused in the browser's words ("Type a time such as 9:30 AM.").
- `localTime` reads the 12-hour time (`to24`) and keeps "HH:MM".

**5. Goal's add box** says "Add to the week's goals" ("Add for the day" once seven are chosen). Next to study is gone.

**6. The days on Goal.** `GoalBoard` draws each day as a section: a band with its name and how many goals ("Fri 18 Dec · 1 goal"), then its goals. Any day and Done keep their small heads.

**7. The menu.**

- `menuPlacement` (components/menu-room) is like `opensUp`. When a clipping card has room on neither side, the list opens below and its row grows to hold it (`SecondaryActions`).
- `MoreMenu`'s `room` prop was hidden by a local of the same name, so its "open above" branch never ran. The local is `edge` now.

## 3. Tests

**New:**

- `tests/time-field.test.ts`:
  - `to24` reads ten typed forms and refuses bad ones;
  - `clockOf`;
  - `localTime` reads "9:30 PM";
  - the field's own contract, now 12-hour (it was 24-hour).
- `tests/sessions.test.ts` and `tests/proxy.test.ts`: unchanged from WI-175.

**Updated** to 12-hour display, only where the expected text was a time on screen: about 50 expectations in 26 files (the reminder templates, Settings' Today line, Jobs' moves, the bell, rows and cards). A script changed only expectations whose 24-hour text, turned 12-hour, equalled what was received. Two inputs it caught by mistake were put back.

**Journeys:**

- the counted goal is made in Goal's add box;
- the kind steps are gone;
- the add button's name;
- routine, quiet-hour and card times in 12-hour.

## 3a. The independent review and the gate's finds

An independent read-only reviewer and four gate runs found these, all fixed:

- **Rumi's plan card refused a time added by hand.** The "Add a goal to this plan" form sent "9:30 PM" where the card needs "HH:MM". It now sends `to24` of the field.
- **The time field dropped its caller's `ref`** (React 19 passes `ref` as a prop). Log time's length chips did nothing. The field now merges both refs, and `LengthFields` reads the start through `to24` and writes the end with `clockOf`.
- **A stale "Type a time" refusal survived a form's reset or a time set from outside.** The field re-checks itself then.
- **Times left in 24-hour:**
  - "Ends 21:30" under Add a goal;
  - the plan lines and "On … at …";
  - "Added to this week … at …";
  - the Revision row and its saved message;
  - an invite's round time;
  - Rumi's routine, interview and move cards.
- **Home's two goals on a phone** took two lines and pushed the day's first goal below the first screen. They now share one line, each cut short, with "Set one" for a goal not set.
- **A row's ⋯ menu on a phone** opened past the card's left edge, because the ⋯ sits at the start of its line there. `menuShift` moves it back inside the card.
- **The first screen** says "Your long-term goal".

Apply the migration to production after a backup, with the session-pooler URL as in `docs/engineering/backup-restore.md`:

```sh
DATABASE_URL='<Supabase session-pooler URL>' DATABASE_SSL=no-verify pnpm db:backup
pnpm db:restore:verify <the backup file>
DATABASE_URL='<Supabase session-pooler URL>' DATABASE_SSL=no-verify pnpm db:deploy
```

It adds one nullable column and its foreign key; the release before it keeps working on the migrated database.

## 5. Left

- The landing still says "Set a Target" in its steps.
- Rumi is told the long-term goal as its Target. The short-term goal is not in its brief yet.

## 6. Live

Applied and merged on 2026-12-14:

- The owner backed up production, verified the backup and applied the migration.
- The production URL needed the `aws-1-ca-central-1` pooler (not `aws-0`) and the password as Render holds it.
- CI was green on `8bc92dd`; it was merged into `main` as `115ad50`, and Render's deployment of it is `success`.
