# Notifications, Web Push and the installable app

## How a reminder travels

1. The scheduler calls `POST /api/notifications/process` every minute.
2. `processNotifications` evaluates the owner's enabled preferences (daily progress, check-in, upcoming/overdue blocks, DSA and technical reviews, job follow-ups, interviews, weekly review) and inserts `NotificationLog` rows. A unique occurrence key makes retries and overlapping runs harmless. **The inbox on Today is always the source of truth.**
3. In the same request, `deliverPending` sends each new, unread, unsent reminder to every active `PushSubscription` of the owner, as an encrypted Web Push message (VAPID, RFC 8291 `aes128gcm`, TTL 12 hours, urgency normal).
4. The browser's push service wakes the service worker (`public/sw.js`), which shows the notification. Clicking it focuses an open CareerOS window or opens one at the reminder's page (`/dsa`, `/learn`, `/jobs/<id>`, `/review` or `/today`). Only same-origin paths are accepted; anything else opens `/today`.

## The owner's own reminder (WI-162, ADR-042)

"Remind me in 20 minutes to call the recruiter" writes one `REMINDER` row with the owner's words and its `scheduledFor` in the future (`src/features/notifications/own-reminder.ts`). Nothing creates it but the owner's ask. It rings when the per-minute cron's `deliverPending` reaches its minute, so **its delivery depends on the external per-minute scheduler** (cron-job.org calling `POST /api/notifications/process`): if that stops, the reminder still shows in the bell and on Home at its time, but no push is sent. It is never in-app only, so quiet hours do not hold it back; its lock-screen line is the owner's words (`rumiPushText`, `source: 'owner-reminder'`). Until its time, every notification reader leaves it out (`scheduledFor <= now`); Home's day and Settings → Reminders list it with Remove, and the fifth switch (`User.remindOwn`) turns new ones off.

## Study Nudges (WI-028, coach in WI-039)

Three optional reminders, all off until the owner turns them on in Settings → Reminders → Study nudges. The rules are `morningDue` and `eveningDue` in `src/features/nudges/domain.ts`; `processStudyNudges` runs first in the same job and lock.

- **Morning:** from the chosen local time for up to three hours, on chosen days, by default only when the day has a study block.
- **Evening check-in:** from the chosen time until quiet hours, only when a study block has ended, is still planned and has no session, and the day is not rested or closed.
- **Never:** in quiet hours (default 22:00–07:30), while paused, on a rest day, while a session is running, more than once per mode a day, or within four hours of the morning nudge.
- **In the app only:** when Silsila was seen in the last five minutes. The shell posts `POST /api/presence` at most every two minutes while a page is visible, which stamps `User.lastActiveAt`. Such rows are `NotificationLog.inAppOnly`, and `deliverPending` never pushes them.
- **Block start (WI-039):** the owner can turn it on separately. It is one nudge when a study block's start has passed by the chosen minutes (5, 10, 15, 20 or 30; 15 by default) with no session and no decision, while the block has not ended. It sends once per block and at most once a day, and respects quiet hours, pause, rest, close and a running session (`blockStartDue`, type `STUDY_BLOCK`). Its card offers Start 20 min, Move to tomorrow and Let go (skipped with the reason "Let go", with Undo).
- **Facts in the text (WI-039):** the morning row lists today's study blocks and any study block from yesterday with no session recorded (`morningBody`). The evening row names the block left and how tomorrow starts (`eveningBody`). These appear only in the app.
- **No doubling up:** an evening check-in keeps that day's daily reminder in the app, and overdue alerts skip study blocks while the check-in is on. While the block-start nudge is on, upcoming and overdue reminders skip study blocks entirely, so one block never produces two notifications.
- **Lock screen:** "Good morning" or "Study check-in" with the general line; a block start reads "A study block has started. Open Silsila to begin or move it."; the afternoon line (WI-101) reads "Rumi has a line for the afternoon." A tap opens `/today#study-nudge`, where the card names the block.
- **Rumi writes the lines (WI-101, ADR-030):** with `StudyNudgeSetting.rumiLines` on and AI configured, the morning, afternoon (`STUDY_MIDDAY`, `middayDue`: a two-hour window from `middayTime`, only while a study block is still ahead) and evening (`recapDue`: every active evening, with the block left if any) rows are queued with their template body and `metadata.rumi = "pending"`. After the locked loop, `writeRumiLines` (`src/features/agent/lines.ts`) takes one pending row per run, reads the part's fixed tools with `runTool`, makes one strict call (`AiFeature.AGENT_LINE`, `LINE_FORMAT`, 150 tokens) and replaces the body only when `lineOk` passes (220 characters, one or two sentences, plain text, no banned or shaming word, every number present in the reads); a rejected line gets one retry, a second failure or a blocked provider leaves the template (`fallback`). `deliverPending` holds a pending row for at most two minutes; the push text stays general. "Too many" on any line rests the afternoon line for seven days (`middayPausedUntil`). The lines never count against Ask Rumi's message rate.

The OS permission prompt still appears only from the Enable button in Settings. Without permission, or on iPhone outside the Home Screen app, nudges stay on Today.

The daily progress reminder therefore reaches a closed app: cron creates it at the preferred local time (default 21:30) when the day has not been reviewed, and push delivers it.

## Delivery rules

| Situation                                               | Behaviour                                                                                                           |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Push service accepts (2xx)                              | `sentAt` is set; the reminder is never pushed again (delivered to at least one device). The inbox row stays unread. |
| 404 / 410 (subscription gone)                           | That device is revoked immediately.                                                                                 |
| 429, 5xx, timeout, network error                        | Retried on the next minute's run, at most **3 attempts** per reminder.                                              |
| Other 4xx (bad VAPID key, payload rejected)             | Counted as a failure; not retried more than 3 times.                                                                |
| A device fails 5 times in a row                         | It is revoked; the owner re-enables it from Settings.                                                               |
| Reminder older than 2 hours, or already read in the app | Not pushed (no late or redundant alerts).                                                                           |
| No enabled device                                       | Nothing is sent and no attempt is counted.                                                                          |
| Push not configured (no VAPID keys)                     | Inbox only; Settings says so.                                                                                       |

Upgrading to WI-008 marks existing reminders as already attempted, so enabling push never replays a backlog. Payloads contain only `Silsila`, one **general line for the reminder's type** (`LOCK_SCREEN_TEXT` in `src/features/push/domain.ts`, for example "A planned block starts soon."), the notification id as the tag, a path and, since WI-112, the type's fixed picture of Rumi (`PUSH_IMAGE`: a path under `/notify/`, the same art for everyone, public without sign-in; shown large by Chrome and Edge on Android and Windows, ignored by Safari and the iPhone; the service worker shows only a path of that shape). Since R2 (Version 2) a push never carries a block title, company, round, note or item name; the named reminder stays in the inbox and on Today, which only show once the device is unlocked. Clicking a notification also posts its id to `/api/notifications/opened` (signed in, owner-scoped), which stamps `NotificationLog.openedAt` once; the stamp runs beside opening the app and never delays it.

## Enabling a device

Settings → Notifications → **Enable notifications**. The permission prompt appears only after that click. The device is stored server-side (endpoint and keys, owner-scoped). **Send test notification** sends to this device only. **Disable this device** removes it on the server and unsubscribes the browser. A device that has never opted in makes no push API calls on page load. Settings lists how many devices are enabled.

## Platform support (honest)

| Platform                                     | Closed-app push                                                                                                     |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Chrome, Edge, Firefox on Windows/macOS/Linux | Yes, while the browser process is running (it may run in the background).                                           |
| Chrome, Firefox, Samsung Internet on Android | Yes. Battery optimisation can delay delivery.                                                                       |
| Safari 16+ on macOS 13+                      | Yes, delivered by the system even when Safari is closed.                                                            |
| iPhone / iPad (iOS/iPadOS 16.4+)             | **Only after Share → Add to Home Screen, opened from the Home Screen icon.** Not in Safari tabs or in-app browsers. |
| Private/incognito windows                    | Usually unavailable or discarded when the window closes.                                                            |

Push is best-effort everywhere: focus modes, Do Not Disturb, low-power modes and the push services themselves can delay or drop alerts. Nothing guarantees delivery at an exact minute. Because the inbox is authoritative, a missed push never loses a reminder.

**Verification status.** Automated tests prove the server side: encryption and VAPID signatures (a test decrypts the real `web-push` output as a browser would), delivery and retry rules against PostgreSQL, dead-device clean-up, the closed-app daily reminder, and the service worker's push/click handlers. Automated browsers cannot hold real push subscriptions (Chromium reports the permission as blocked, Playwright's Firefox and WebKit builds have no push service), so **delivery to a real phone or desktop has not been verified** and must be checked manually after deployment (see [onboarding](../product/onboarding.md)).

## Installable app (PWA)

`/manifest.webmanifest` declares CareerOS as a standalone app (start URL `/today`, theme `#244e3b`) with 192/512 px and maskable icons; `apple-touch-icon.png` covers iOS. Install from the browser menu (desktop Chrome/Edge "Install", Android "Add to Home screen", iOS Share → Add to Home Screen).

There is **no offline mode**. The service worker handles push and notification clicks only and deliberately caches nothing: every page is private and must be fresh. Opening the app offline shows the browser's offline page.

## Voice (WI-104)

Rumi's microphone uses the browser's recognition (`webkitSpeechRecognition` / `SpeechRecognition`, `continuous = false`, interim results, a stop after two seconds of silence) and the reading aloud uses `speechSynthesis`, both feature-detected in `src/lib/speech.ts`; where a browser has no recognition (Firefox, and any standalone mode that lacks it) the microphone button never renders. The R6 spike lives on as Settings → Voice → **Check this device**: it says whether this browser has speech to text and reading aloud, and tries each on a press, so the owner can check the iPhone tab and the Home Screen app themselves. On iOS, reading aloud starts only after a tap; a reply read aloud stops when the drawer closes or a new question is sent. The `Permissions-Policy` header allows the microphone for Silsila's own pages only.

## Operations

- Generate VAPID keys once (`pnpm exec web-push generate-vapid-keys`) and keep them stable. Rotating them invalidates every subscription.
- Settings → System status shows the notification job's last success. Server logs show `[notifications] processed {candidates, notifications, delivered, failed, revoked}` per run.
- A device that stops receiving: open Settings on it, **Disable this device**, then **Enable notifications** again.
