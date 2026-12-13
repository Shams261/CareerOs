# Roadmap

What has shipped, what is still open, and what could come next. Nothing here is built until the owner says so, one work item at a time.

## Version 2 is live (2026-12-12)

Version 2 is live at <https://usesilsila.me> since 2026-12-12, when WI-168 and its migration reached production. In the CHANGELOG's numbering it is 4.0.0 (version numbers live only in the CHANGELOG). The latest migration in production is `20261213000000_sprints` (WI-169).

### How it was decided

- **2026-12-02, the usage audit.** After 36 days of the owner's own data, the first reading was "little work was done". The owner corrected it: the work was done and not recorded, because recording took too many steps. The owner set six steps in order, replacing the phases of [the V2 proposal](V2-PROPOSAL.md): 1 logging in one tap and voice that hears Hinglish; 2 a streak on all seven days; 3 Rumi's reminders; 4 a minimal Practice; 5 Rumi as a coach; 6 a Progress page and the clean-up (Jobs stays). Step 1 became WI-149; the owner asked for steps 2 to 6 in one work item, WI-150.
- **2026-12-04, the product audit** (the product 5 of 10, the engineering 8.5). The owner approved one shape for anyone who studies or works toward something: a **Target**, **this week's goals**, **today's goals** ([ADR-036](../architecture/decisions.md#adr-036--one-shape-a-target-this-weeks-goals-todays-goals)). Sign-in stays the owner's alone. Features that lost their entry point were hidden first and deleted later (WI-163).
- **2026-12-05 to 2026-12-11, the screen-by-screen review.** Each screen was audited by independent reviewers, the owner chose among the proposals, and most screens then got one work item for their bugs and one for their redesign.
- **2026-12-12, the final audit.** Four independent auditors went through the whole app; WI-166 to WI-168 fixed every finding.

### What shipped

| Work item                 | What the owner sees                                                                                                                                                                       | Decision          |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| WI-147, WI-148            | Practice as the one DSA workspace (three phases, lessons); the Practical Software Engineering roadmap, whose exercises are generated from a prompt and never stored                       | ADR-032, ADR-033  |
| WI-149                    | Logging in one tap: Start makes the goal and the session, "How did it go?" records the attempt, "Log what I did"; voice that hears Hindi and Hinglish                                     | ADR-034           |
| WI-150, WI-151            | One streak by the owner's rule, with a bridge; Rumi's reminders before and after a goal and an evening wrap, in Hinglish; Progress in the menu                                            | ADR-035           |
| WI-152 and its follow-ups | The simple shape: Home, the Goal page, a goal's Start, Done and Move, one header with the streak and the bell; the whole app in Tailwind                                                  | ADR-036           |
| WI-153                    | Any person: four reminders with their own switches, Practice and Jobs as areas that can be off, a three-step first screen, an editable timezone                                           | ADR-037           |
| WI-154, WI-155            | Practice's bugs; a minimal Practice: the Current study, solved as any attempt, a revision ladder the owner sets, Mark done on a pattern                                                   | ADR-038           |
| WI-156, WI-157            | Progress's bugs; one week number ("4 of 6 goals · 5 of 7 days counted") and Close the week on Progress                                                                                    | ADR-039           |
| WI-158, WI-159            | Roadmap's bugs; an item as one row like a Practice lesson, revision by the owner's switch per roadmap, ready roadmaps added by choice                                                     | ADR-040           |
| WI-160, WI-161            | Jobs' bugs; "Your move" and "Waiting on them", five stages on screen, "How did it go?" on an interview, job steps on Home and Goal                                                        | ADR-041           |
| WI-162 (three merges)     | Rumi acts: small changes at once and larger ones on a card, a receipt with Undo under every change, the owner's own reminder in their words, Stop, History, an eval on the real model     | ADR-042           |
| WI-163                    | The code nothing reached any more is deleted; the database is untouched                                                                                                                   | —                 |
| WI-164, WI-165            | Settings' bugs; Settings as rows (a name, one fact, one control), one switch, quiet hours the owner sets, "what still rings today"                                                        | ADR-043           |
| WI-166, WI-167, WI-168    | The final audit: quiet hours hold every reminder but the owner's own, Undo everywhere it was missing and run once, one type scale, Practice's marks per phase, a missing page answers 404 | ADR-038 (amended) |

### After Version 2 (2026-12-12 to 2026-12-13)

The owner's asks once Version 2 was in use, one work item at a time, each live before the next began:

| Work item | What the owner sees                                                                                                                                            | Decision |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| WI-169    | Start fresh (keep the stretch as a sprint or not), a sprint length, saved sprints as bubbles with their report                                                 | ADR-044  |
| WI-170    | The trail poster look; Goal's week as the Weekly Express and Home's day as the Daily Express                                                                   | ADR-045  |
| WI-171    | This sprint so far, as bubbles on Progress                                                                                                                     | —        |
| WI-172    | A public landing page at `/`; anyone but the owner reads that Silsila is in early access                                                                       | —        |
| WI-173    | The landing page redrawn: the name in dotted letters, the live Weekly Express, one Sign in, a night footer with the name's meaning and the maker's links       | —        |
| WI-174    | The walk-through's fixes: the day's first action on a laptop's first screen, numbers that agree, the bell's jobs as one row, backlogs show today's three first | —        |

What each part does now and where it lives is in [features](../architecture/features.md); every change is in the [changelog](../../CHANGELOG.md). The last ten handoffs are in `docs/`; older ones are in git history ([HISTORY](../HISTORY.md)).

## Open: the owner's steps

| Item                                             | Why                                                                                                                                                                                                                   |
| ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Set up the workspace                             | A Target, this week's goals, a routine and the name in Settings → You                                                                                                                                                 |
| Checks on the Android phone                      | A reminder by day and none in quiet hours, Talk in Hinglish, Rumi's Stop, Undo after Remove on Goal, push in Chrome and the installed app                                                                             |
| Confirm the privacy contact                      | `/privacy` shows `PRIVACY_CONTACT_EMAIL`, or the owner's email if that is unset                                                                                                                                       |
| Delete the orphan test events                    | Old test events in the Silsila Google calendar                                                                                                                                                                        |
| Publish the default bundle with WI-148's roadmap | So the Practical Software Engineering roadmap is offered under "Add a ready roadmap" in a new workspace (WI-148's handoff, section 8, in git history)                                                                 |
| Confirm what WI-152 chose                        | It took two choices to keep moving: a logged goal counts the day for the streak, and "offline" means work recorded afterwards (no queue for writes made with no network). WI-152's handoff, section 4, in git history |

## Open: small engineering items

From the audit of 2026-11-02 (`docs/audits/`), checked against the code on 2026-12-12.

| Item                                                                                                        | User problem                                                                   | Priority | Complexity | Dependencies                                                   | State                                                                                                  |
| ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | -------- | ---------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Indexes on `ActualSession.taskId`, `DsaAttempt.actualSessionId`, `LearningActivity.actualSessionId` (BE-12) | Deleting a goal or a session scans these tables as they grow                   | P3       | S          | A migration, applied to the personal database before the merge | Open: the schema has none of the three                                                                 |
| Claim push rows before sending (BE-4)                                                                       | Two overlapping scheduler calls could, rarely, send one push twice             | P3       | S          | —                                                              | Open: `deliverPending` reads rows, sends, then marks them                                              |
| Undo all-or-nothing (BE-11)                                                                                 | A failure halfway through a multi-step Undo could leave a half-restored record | P3       | M          | Undo kinds                                                     | Open. The other half, BE-10 (a double press), is done: since WI-167 every Undo is sealed and runs once |
| One reminder read per owner (BE-15)                                                                         | Redundant reads in the reminder loop                                           | P3       | S          | —                                                              | Open; since WI-153 the loop covers fewer kinds                                                         |
| Error capture with a reference (privacy-scrubbed)                                                           | Server errors are found only by reading Render's log                           | P3       | S–M        | A provider choice (owner)                                      | Open                                                                                                   |
| Database TLS with certificate verification                                                                  | `DATABASE_SSL=no-verify` encrypts but does not verify                          | P3       | S          | The Supabase CA in the environment                             | Open: the code supports `verify-full` with `DATABASE_SSL_CA`; production still uses `no-verify`        |

## Open: maintainability

| Item                                                  | User problem                                                               | Priority | Complexity            | State                                                                                                       |
| ----------------------------------------------------- | -------------------------------------------------------------------------- | -------- | --------------------- | ----------------------------------------------------------------------------------------------------------- |
| Shrink the two-way feature pairs (CQ-6, CQ-7)         | Changes in one feature ripple into another                                 | P3       | M, over several items | Nine pairs left (thirteen at the audit); `tests/boundaries.test.ts` lets the list only shrink               |
| One place for counts and dates in copy (CQ-10, CQ-11) | Inline plurals instead of `plural()`, duplicated formatters                | P3       | S                     | Open                                                                                                        |
| What WI-163 kept for the owner's word                 | Code that does nothing a screen shows                                      | P3       | S                     | `writeRumiLines`, `learnNudgeTimes`, `closeNudges`, `restoreCurriculumAction` (WI-163's handoff, section 4) |
| Columns nobody reads                                  | Schema weight; WI-163 left the database untouched by the owner's rule      | P3       | S                     | Open; needs a migration and the owner's word (for example `User.weeklyTarget`, unread since WI-157)         |
| The two CSS Modules                                   | Two styles outside Tailwind (Home's daily line, Add a goal's quick fields) | P3       | S                     | Open; they move to Tailwind when they are next touched                                                      |

Done since the audit and dropped from this list: pages moved to Tailwind (the whole app since 2026-12-06), and code kept alive only by tests (CQ-14, deleted in WI-163).

## Next: the owner's choice

Version 2 is complete. What comes next is the owner's choice, made after using it; nothing below starts without the owner's word.

- **Use it.** Two weeks of real use before more features, as after every earlier version.
- **Rumi's later stages.** Stages 2 and 3 of the Rumi plan (section 14 of `output/rumi-plan/WI-162-RUMI-PLAN.md`, not committed; WI-162's handoff).
- **The engineering and maintainability items above**, one at a time.
- **Sign-up for other people** (their own data, their own AI spend): a project of its own.

### Hosting decision

| Option                                    | What it fixes                                                      | Cost                | Notes                                                                    |
| ----------------------------------------- | ------------------------------------------------------------------ | ------------------- | ------------------------------------------------------------------------ |
| Stay on free tiers                        | —                                                                  | US$0                | Sleeping instance, cross-region round trips, a day of possible data loss |
| Render Starter + Supabase Pro, one region | Cold starts, latency, provider backups with point-in-time recovery | About US$32 a month | ADR-014's addendum when chosen                                           |

## Not planned

- Bringing Learn back into the navigation (removed on purpose; it opens by URL only).
- Scores, badges or any comparison with anyone else. The one streak is the owner's own rule (ADR-035).
- A fixed AI spending cap in code (the owner sets the monthly limit in Settings → Rumi).
