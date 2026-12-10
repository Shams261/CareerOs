# Roadmap

What comes next. Nothing here is built until the owner says so, one work item at a time.

## Version 2: the owner's order of 2026-12-02

After the usage audit of 2026-12-02 (36 days of the owner's own data), the owner set the next version's order. It replaces the phases of [the V2 proposal](V2-PROPOSAL.md) and ends the "use only" period. The audit's first reading was "little work was done"; the owner corrected it: the work was done and not recorded, because recording took too many steps. So the first step is the recording itself.

| Step | What                                                                                                                          | State                                                                                                                        |
| ---- | ----------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| 1    | Logging in one tap, and voice that hears Hinglish                                                                             | WI-149 ([ADR-034](../architecture/decisions.md#adr-034--logging-is-one-tap-start-makes-the-block-the-answer-is-the-attempt)) |
| 2    | A streak on all seven days, and Today as "Now"                                                                                | WI-150                                                                                                                       |
| 3    | Rumi's reminders: the day's plan an hour before the first block, a reminder before each block, a Google Calendar notification | WI-150 (built with the rest, the owner's choice of 2026-12-02)                                                               |
| 4    | A minimal Practice                                                                                                            | WI-150                                                                                                                       |
| 5    | Rumi as a coach                                                                                                               | WI-150                                                                                                                       |
| 6    | A Progress page, and the clean-up (Jobs stays: the search is active)                                                          | WI-150                                                                                                                       |

On 2026-12-02 the owner then asked for steps 2 to 6 in one work item (WI-150, [ADR-035](../architecture/decisions.md#adr-035--version-2-a-streak-by-the-owners-rule-reminders-before-and-after-and-progress)). The rules the owner set for step 2:

- A day counts with 25 minutes of focus or one problem or lesson logged, on any of the seven days.
- A broken streak can be repaired: a comeback session within 48 hours and one saved point keep it. One point at the start, one more for every seven counted days, two at most. The reason is recorded.
- The gap is shown once, plainly, with the way to repair it. The weekly commitment is five sessions.

The owner's rules for step 3 (2026-12-02):

- **Before:** an hour before the day's first block, Rumi tells the whole day's plan; 30 minutes before each block, one reminder. Each carries the streak and one quotation. Google Calendar shows its own notification as well.
- **After:** when a block's start has passed and it was not started, Rumi says so (the owner asked for both: told before, and called out after).
- Rumi speaks first, in Hinglish, firmly. Everything stays minimal.

What WI-150 left for later is listed in its handoff (`docs/WI-150-HANDOFF.md`, "Not built").

## The simple shape: the owner's decisions of 2026-12-04

After the product audit of 2026-12-04 (the product rated 5 of 10, the engineering 8.5) the owner approved one shape for anyone who studies or works toward something: a **Target**, **this week's goals**, **today's goals** ([ADR-036](../architecture/decisions.md#adr-036--one-shape-a-target-this-weeks-goals-todays-goals)). The shape is for any person; sign-in stays the owner's. Features that lost their entry point are hidden first and deleted later.

| Item   | What                                                                                                                                                                                                                                                                                                                                                                               | State                                 |
| ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| WI-152 | The shape itself: goals with Start, Done and Move, the Goal page, Home in four states, one Practice recommendation, fewer pushes, Progress with the week's goals                                                                                                                                                                                                                   | Live since 2026-12-04                 |
| WI-153 | Reminders from thirteen kinds to about four; switches for Practice and Jobs; a first screen for a new person (their own kinds, their timezone)                                                                                                                                                                                                                                     | Live 2026-12-06 (ADR-037)             |
| WI-154 | Six Practice bugs from the review of 2026-12-06: an attempt taking another problem's session, a passed revision step read as due, a dropped press taking the page down, a paused session offered as Start, a curriculum pattern renamed, an area that is off still loading                                                                                                         | Live 2026-12-06                       |
| WI-155 | The Practice redesign from the same review, reworked to the owner's brief: a current study, solved as any attempt, a ladder the owner sets, Mark complete                                                                                                                                                                                                                          | Live 2026-12-06 (ADR-038, migration)  |
| WI-156 | The Progress and Weekly review bugs from the review of 2026-12-07: a failed streak read taking every page down, a finished goal removed or undone after its day, Done on a week that ended, Progress failing whole for one section, hidden areas in the season, the review's mislabelled weeks, untrue bridge and streak words, the review's copy, its cost, and four smaller ones | Live 2026-12-07 (no migration)        |
| WI-157 | The Progress redesign from the same review: one week number ("goals · days counted"), "Close the week" on Progress, a calm streak and its history; the word "focus" goes (recorded time counts every kind, the owner's decision of 2026-12-07)                                                                                                                                     | Live 2026-12-07 (no migration)        |
| WI-158 | The Roadmap bugs from the review of 2026-12-07: a re-import that relinked an item and undid its Done, Restore and import taking over the owner's roadmap of the same name, a re-import reverting the owner's edits, Remove and Undo losing data, the wrong roadmap opening, copying the prompt starting an item, the request cost, and the small fixes                             | Live 2026-12-07 (no migration)        |
| WI-159 | The Roadmap redesign from the same review: an item as a Practice lesson row, a Current study banner, the revision ladder by the owner's choice, one Add to this week, the curriculum by choice                                                                                                                                                                                     | Live 2026-12-07 (ADR-040, migration)  |
| WI-160 | The Jobs bugs from the review of 2026-12-07: closing an application cancels its future interviews with one Undo, a round's goal keeps its time and waits for a running session, reminders follow the record, prep items wrap, smaller application pages                                                                                                                            | Built 2026-12-07 (no migration)       |
| WI-161 | The Jobs redesign from the same review: one "Your move" list, five stages with one control, "How did it go?", job steps in Home's and Goal's day lists, interview formats removed, one Prepare                                                                                                                                                                                     | Not started                           |
| WI-162 | Rumi acts, in three merges from the Rumi review of 2026-12-08 (ADR-042): A, Rumi you can trust (the registry, the eval, trust, the app's words, one chat); B, Rumi reads what the screens show and does the day's verbs; C, the owner's reminder and routine, cost and truth, memory                                                                                               |
| WI-163 | Delete what WI-152 and WI-153 hid, once two weeks of use show nothing is missed (lists in their handoffs)                                                                                                                                                                                                                                                                          | Not started                           |
| Later  | Sign-up for other people (their own data, their own AI spend)                                                                                                                                                                                                                                                                                                                      | Not planned yet; a project of its own |

Questions WI-152 leaves for the owner are in its handoff ("Decisions for the owner").

## Still open from the audit of 2026-11-02: measures and owner checks

| Item                                            | User problem                                                                                     | Value                                  | Priority | Complexity | Dependencies              | Risks                                                                              |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------ | -------------------------------------- | -------- | ---------- | ------------------------- | ---------------------------------------------------------------------------------- |
| Two weeks of UAT with the Rumi 2 and 3 measures | It is not yet known which of Rumi's lines, writes, cards and voice the owner keeps using         | Decisions from data instead of guesses | P1       | None (use) | —                         | Feature work restarting before the two weeks end, as happened after the last audit |
| Owner device checks                             | Push, voice and the installed app were never run on the owner's Android phone                    | Confidence in the phone path           | P1       | S (owner)  | The owner's Android phone | —                                                                                  |
| Confirm the privacy contact                     | `/privacy` shows the address from `PRIVACY_CONTACT_EMAIL`, or the owner's email if that is unset | Says what the owner intends publicly   | P2       | XS (owner) | Render environment        | —                                                                                  |

## Next: small engineering items from the audit

| Item                                                                                                        | User problem                                                                  | Value                               | Priority | Complexity | Dependencies                                                   | Risks                                             |
| ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | ----------------------------------- | -------- | ---------- | -------------------------------------------------------------- | ------------------------------------------------- |
| Indexes on `ActualSession.taskId`, `DsaAttempt.actualSessionId`, `LearningActivity.actualSessionId` (BE-12) | Deleting a block or a session scans these tables as they grow                 | Bounded deletes and undos           | P3       | S          | A migration, applied to the personal database before the merge | None beyond the usual migration care              |
| Claim push and line rows before sending (BE-4)                                                              | Two overlapping scheduler calls could, rarely, send one push twice            | No duplicate push                   | P3       | S          | —                                                              | Must keep the inbox row on push failure           |
| Undo idempotency and atomicity (BE-10, BE-11)                                                               | A double-pressed Undo or a failure halfway could leave a half-restored record | Undo always all-or-nothing          | P3       | M          | Undo kinds                                                     | Many kinds to cover                               |
| One reminder read per owner, not per preference (BE-15)                                                     | Redundant reads every minute                                                  | Less database work on the free tier | P3       | S          | —                                                              | —                                                 |
| Error capture with a reference (privacy-scrubbed)                                                           | Server errors are found only by reading Render's log                          | Faster detection                    | P3       | S–M        | A provider choice (owner)                                      | Personal data in error payloads; must scrub       |
| Database TLS with certificate verification                                                                  | `DATABASE_SSL=no-verify` encrypts but does not verify                         | Closes a man-in-the-middle gap      | P3       | S          | The Supabase CA in the environment                             | A wrong CA stops the app; test on a branch deploy |

## Later: maintainability

| Item                                                  | User problem                                | Value              | Priority | Complexity            | Dependencies                                   | Risks                                             |
| ----------------------------------------------------- | ------------------------------------------- | ------------------ | -------- | --------------------- | ---------------------------------------------- | ------------------------------------------------- |
| Shrink the 13 two-way feature pairs (CQ-6, CQ-7)      | Changes in one feature ripple into another  | Cheaper work items | P3       | M, over several items | The boundaries test (the list may only shrink) | Churn without user value if done all at once      |
| Pages move to Tailwind when they are next redrawn     | Two styling systems side by side            | One system         | P3       | Per page              | WI-137's rule: never a separate rewrite        | Visual regressions; compute-style checks per page |
| Retire code kept alive only by tests (CQ-14)          | Dead code read and maintained               | Smaller codebase   | P3       | S                     | Agreement on removing the tests that cover it  | —                                                 |
| One place for counts and dates in copy (CQ-10, CQ-11) | 46 inline plurals and duplicated formatters | Consistent words   | P3       | S                     | `plural`, `shortDate`, `hhmm`                  | —                                                 |

## Hosting decision (after UAT)

| Option                                    | What it fixes                                                      | Cost                | Notes                                                                    |
| ----------------------------------------- | ------------------------------------------------------------------ | ------------------- | ------------------------------------------------------------------------ |
| Stay on free tiers                        | —                                                                  | US$0                | Sleeping instance, cross-region round trips, a day of possible data loss |
| Render Starter + Supabase Pro, one region | Cold starts, latency, provider backups with point-in-time recovery | About US$32 a month | ADR-014's addendum when chosen                                           |

## Not planned

- Bringing Learn back into the navigation (removed on purpose).
- Scores, badges or any comparison with anyone else. (The streak is the owner's own rule since WI-150, ADR-035.)
- Multi-user accounts.
- A fixed AI spending cap in code (the owner sets the monthly limit in Settings).
