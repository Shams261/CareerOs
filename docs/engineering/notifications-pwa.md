# Notifications, Web Push and the installable app

## How a reminder travels

1. The scheduler calls `POST /api/notifications/process` every minute ([cron table](operations.md#scheduled-jobs)).
2. `processNotifications` (`src/features/notifications/service.ts`) works out, for each owner and under the owner lock, which reminders are due, and inserts `NotificationLog` rows. A unique key per occurrence (`reminderKey`) makes retries and overlapping runs harmless. **The inbox is the source of truth:** the bell in the header lists unread rows whose time has come.
3. In the same request, `deliverPending` (`src/features/push/service.ts`) sends each fresh, unread, unsent row that is not in-app only to every active `PushSubscription` of the owner, as an encrypted Web Push message (VAPID, RFC 8291 `aes128gcm`, TTL 12 hours, urgency normal), at most 100 rows a run.
4. The browser's push service wakes the service worker (`public/sw.js`), which shows the notification. Clicking it navigates an open Silsila window (or opens one) to the reminder's page and posts its id to `/api/notifications/opened`. Only same-origin paths are accepted; anything else opens `/today`.

## What sends (WI-153: four reminders, plus Jobs' two and the owner's own)

Each has its own switch in Settings → Reminders. Every other notification type (the daily review, the check-in, the older before and after reminders, the weekly review and the study nudges) is retired: nothing new is created for it (`preferenceSends`), and old rows stay.

| Reminder                | Type (stored)                      | When                                                                                                                                                                                                                                        | Switch                       |
| ----------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| Plan                    | `STUDY_MORNING`                    | Once a day, from an hour before the day's first goal until it starts, while that goal has no record.                                                                                                                                        | `User.remindPlan`            |
| Goal                    | `UPCOMING_BLOCK`, `STUDY_BLOCK`    | 30 minutes before each open goal; and 10 minutes after its start with nothing begun (until its end or an hour after the start, never while a session runs). One row per goal and start time.                                                | `User.remindGoal`            |
| Wrap                    | `STUDY_EVENING`                    | Once a day from 21:00. It goes to the lock screen only as a recovery (something planned today has no record and the day does not count yet); otherwise it is the day's summary in the bell (`wrapDelivery`). It waits while a session runs. | `User.remindWrap`            |
| Revision                | `TECHNICAL_REVIEW`, `DSA_REVISION` | Once a day from the chosen time when anything is due: roadmap items on a roadmap with revision on and Learn topics; Practice's problems only while Practice is on.                                                                          | the Revision preference rows |
| Job follow-up (Jobs on) | `JOB_FOLLOW_UP`                    | From the chosen time on an application's planned follow-up day, and once for a follow-up already overdue.                                                                                                                                   | its preference row           |
| Interview (Jobs on)     | `INTERVIEW`                        | Within a day of a scheduled round, and again within the chosen minutes of it.                                                                                                                                                               | its preference row           |
| The owner's own         | `REMINDER`                         | At the minute the owner asked for (below).                                                                                                                                                                                                  | `User.remindOwn` ("Yours")   |

Rumi's three (Plan, Goal, Wrap; `src/features/reminders/`) are fixed Hinglish templates filled from the records, never a model's text (ADR-035). Nothing is sent on a rest day or a closed day, and nothing is pushed on a day with nothing planned (the Wrap then stays in the bell). Settings → Reminders → Today lists what still rings today (`ringsToday`).

## Quiet hours (WI-166)

The owner's quiet hours (Settings → Reminders → Quiet hours; default 22:00 to 07:30 in the owner's zone, stored on `StudyNudgeSetting`; equal ends mean none) hold every reminder except the owner's own, twice:

- **At creation:** every row the reminder job makes in quiet hours is `inAppOnly` (`processNotifications`' `queue` and `processRumiReminders`).
- **At delivery:** `deliverPending` checks each owner's quiet hours again and marks any row that is not `REMINDER` in-app only instead of pushing it. This catches a row made just before quiet hours began.

A held reminder waits in the bell; it is never pushed later.

## The owner's own reminder (WI-162, ADR-042)

"Remind me in 20 minutes to call the recruiter" writes one `REMINDER` row with the owner's words and its `scheduledFor` in the future (`src/features/notifications/own-reminder.ts`, Rumi's `set_reminder`). Nothing creates it but the owner's ask. Until its time, every notification reader leaves it out (`scheduledFor <= now`); Home's day and Settings → Reminders list it with Remove (`cancel_reminder` from Rumi).

- It rings when the per-minute cron's `deliverPending` reaches its minute, **even in quiet hours**, and its lock-screen line is the owner's words (`rumiPushText`, `source: 'owner-reminder'`, capped at 300 characters). So its delivery depends on the external per-minute scheduler: if that stops, the reminder still shows in the bell at its time, but no push is sent.
- With "Yours" off (`User.remindOwn`, WI-164), none rings: at its minute it is marked in-app only and waits in the bell, and turning the switch on later never pushes one whose time has passed.

## Delivery rules

| Situation                                               | Behaviour                                                                                                           |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Push service accepts (2xx)                              | `sentAt` is set; the reminder is never pushed again (delivered to at least one device). The inbox row stays unread. |
| 404 / 410 (subscription gone)                           | That device is revoked immediately.                                                                                 |
| 429, 5xx, timeout, network error                        | Retried on the next minute's run, at most **3 attempts** per reminder.                                              |
| Other 4xx (bad VAPID key, payload rejected)             | Counted as a failure; not retried more than 3 times.                                                                |
| A device fails 5 times in a row                         | It is revoked; the owner turns it on again from Settings.                                                           |
| Reminder older than 2 hours, or already read in the app | Not pushed (no late or redundant alerts).                                                                           |
| Quiet hours, any type but `REMINDER`                    | Marked in-app only; waits in the bell.                                                                              |
| `REMINDER` while "Yours" is off                         | Marked in-app only; waits in the bell.                                                                              |
| A Rumi line still being written (`metadata.rumi`)       | Waits at most two minutes, then goes with its template.                                                             |
| No enabled device                                       | Nothing is sent and no attempt is counted.                                                                          |
| Push not configured (no VAPID keys)                     | Inbox only; Settings → Reminders → This device says so.                                                             |

**What a push says.** Payloads contain `Silsila` as the title, one line, the notification id as the tag, a path, and for some types a fixed picture of Rumi (`PUSH_IMAGE`: a path under `/notify/`, the same art for everyone, public without sign-in; shown large by Chrome and Edge on Android and Windows, ignored by Safari and the iPhone; the service worker shows only a path of that shape). The line is the type's general line (`LOCK_SCREEN_TEXT` in `src/features/push/domain.ts`, for example "A planned goal starts soon."), so a push never carries a goal title, company, round, note or item name (R2, Version 2; `tests/push-privacy.test.ts`). Two kinds bring their own line, read only from a row the server marked: Rumi's reminders (times, the streak and a quotation, never a goal's title; `source: 'rumi-reminder'`) and the owner's own reminder (their words). The named reminder stays in the bell, which shows only once the device is unlocked.

**Where a click opens** (`notificationPath`): Practice revision `/dsa`; a job follow-up `/jobs/<id>`; an interview `/jobs`; the weekly review `/progress`; Rumi's Plan, late Goal and Wrap `/today#study-nudge`; everything else `/today`. The click also posts the id to `/api/notifications/opened` (signed in, owner-scoped), which stamps `NotificationLog.openedAt` once; the stamp runs beside opening the app and never delays it.

Upgrading to WI-008 marked existing reminders as already attempted, so enabling push never replays a backlog. Read reminders are deleted 180 days after they were due (never a job follow-up or an unread one; WI-134).

## Enabling a device

Settings → Reminders → **This device** → **Turn on**. The permission prompt appears only after that press. The device is stored server-side (endpoint and keys, owner-scoped); a subscription is accepted only for the browsers' push services (FCM, Mozilla, Apple, Windows; `subscriptionInput`). **Send a test** sends to this device only (no inbox row). **Turn off** removes it on the server and unsubscribes the browser. A device that has never opted in makes no push API calls on page load. The Reminders group's line shows how many devices are on and when a reminder was last sent.

## Platform support (honest)

| Platform                                     | Closed-app push                                                                                                     |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Chrome, Edge, Firefox on Windows/macOS/Linux | Yes, while the browser process is running (it may run in the background).                                           |
| Chrome, Firefox, Samsung Internet on Android | Yes. Battery optimisation can delay delivery.                                                                       |
| Safari 16+ on macOS 13+                      | Yes, delivered by the system even when Safari is closed.                                                            |
| iPhone / iPad (iOS/iPadOS 16.4+)             | **Only after Share → Add to Home Screen, opened from the Home Screen icon.** Not in Safari tabs or in-app browsers. |
| Private/incognito windows                    | Usually unavailable or discarded when the window closes.                                                            |

Push is best-effort everywhere: focus modes, Do Not Disturb, low-power modes and the push services themselves can delay or drop alerts. Nothing guarantees delivery at an exact minute. Because the inbox is authoritative, a missed push never loses a reminder.

**Verification status.** Automated tests prove the server side: encryption and VAPID signatures (a test decrypts the real `web-push` output as a browser would), delivery and retry rules against PostgreSQL, quiet hours at creation and at delivery (`tests/final-audit-wi166-database.test.ts`), dead-device clean-up and the service worker's push and click handlers. Automated browsers cannot hold real push subscriptions (Chromium reports the permission as blocked; Playwright's Firefox and WebKit builds have no push service). Push was enabled on two real devices in WI-050; the owner's phone is Android, so the real-device check is Chrome on Android and the installed app. A check after WI-166 is still the owner's: a reminder on the lock screen by day, none at night except their own.

## Installable app (PWA)

`/manifest.webmanifest` (`src/app/manifest.ts`) declares Silsila as a standalone app (start URL `/today`, scope `/`, background and theme `#F6F3EC`) with 192 and 512 px and maskable icons; `apple-touch-icon.png` covers iOS. Install from the browser menu (desktop Chrome or Edge "Install", Android "Add to Home screen", iOS Share → Add to Home Screen).

There is **no offline mode**. The service worker handles push and notification clicks only and deliberately caches nothing: every page is private and must be fresh. `/sw.js` is served `no-cache` so fixes reach devices. Opening the app offline shows the browser's offline page.

## Voice (WI-104)

Rumi's microphone uses the browser's recognition (`webkitSpeechRecognition` / `SpeechRecognition`, `continuous = false`, interim results, a stop after two seconds of silence) and reading aloud uses `speechSynthesis`, both feature-detected in `src/lib/speech.ts`; where a browser has no recognition (Firefox, and any standalone mode that lacks it) the microphone button never renders. Settings → Rumi → Talk to Rumi → Change holds the language (English, or Hindi and Hinglish since WI-149) and **Check this device**, which says whether this browser has speech to text and reading aloud and tries each on a press. On iOS, reading aloud starts only after a tap; a reply read aloud stops when the drawer closes or a new question is sent. The `Permissions-Policy` header allows the microphone for Silsila's own pages only.

## Operations

- Generate VAPID keys once (`pnpm exec web-push generate-vapid-keys`) and keep them stable. Rotating them invalidates every subscription.
- Server logs show `[notifications] processed {candidates, notifications, delivered, failed, revoked}` per run. The job's last success is in `JobRun` (`notifications`), and `/api/health` reads `jobs: stale` after 15 minutes without one ([operations](operations.md#health-and-monitors)).
- A device that stops receiving: on that device, Settings → Reminders → This device → **Turn off**, then **Turn on** again, and **Send a test**.
