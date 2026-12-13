# Owner onboarding checklist

For the owner's first days on a deployed Silsila. The app leads with the first steps itself: until the workspace has held a goal, Home is a three-step first screen (WI-153), and Practice, Roadmap and Jobs each offer their own first step when they are empty.

## Sign in

- [ ] Open `https://<host>`: signed out it is the landing page (WI-172); press **Sign in**, then **Continue with Google** with the account in `OWNER_EMAIL`. Only that verified address can sign in; a database that already belongs to another owner refuses rather than making a second workspace.
- [ ] Sign-in lasts 30 days per browser. Settings → You → **Signed in** lists the devices and signs out the others.

## The first screen

Home shows three steps on one screen. Only the third is needed.

- [ ] **1 Your timezone.** A new workspace offers the browser's zone; type a city to find another ("kolk" finds Asia/Kolkata). The timezone decides every local day, the streak and every reminder time. In the same step, tick **I practise coding problems** to keep Practice and **I'm looking for a job** to keep Jobs; both are on by default. Press **Save**.
- [ ] **2 Your Target** (optional). **Set a target**: what you are working toward, with a date if there is one.
- [ ] **3 Your first goal.** **Add my first goal**: a title is enough. Adding it ends the first screen; Home then shows the day.

Everything here can be changed later: the timezone in Settings → You (Silsila shows what moves, the streak included, before it saves), Practice and Jobs in Settings → Areas (Off hides an area everywhere and deletes nothing), the Target on Goal.

## Make the week yours

- [ ] **Goal** (the menu's second place): add this week's goals, seven at most. A goal is a problem, a roadmap item or your own words; give it a day and a time if you like.
- [ ] Goal → **Add a routine** for what repeats (what, which days, what time). A new routine fills the days already planned from today to Sunday. Editing a routine changes days not planned yet, unless you choose to apply it to planned days (previewed first). Next week is planned from the routines by **Prepare next week from my routines** on Goal.
- [ ] **Practice** (if on): **Add the DSA curriculum**. Practice then shows the Current study and three phases; Start on a pattern makes it the current study, and Mark done marks it in that phase.
- [ ] **Roadmap**: **Add a ready roadmap**, or make your own.
- [ ] **Jobs** (if on): add the applications already in flight, with their next step and its date.

## Reminders on your devices

- [ ] Settings → Reminders → **This device** → **Turn on**, allow the prompt, then **Send a test** and confirm it arrives. Do this on each device you want reminders on.
- [ ] Android: install Silsila from Chrome's menu and turn notifications on from the installed app too. iPhone or iPad: Share → **Add to Home Screen** first, then turn notifications on from the icon.
- [ ] Read the reminders' rows. **Plan** rings an hour before the first goal, **Goal** 30 minutes before a goal (and 10 minutes after a start with nothing begun), **Wrap** from 21:00 when something planned today has nothing recorded, **Revision** once a day when something is due, at a time you set. **Yours** are the one-off reminders you ask Rumi for. With Jobs on, **Job follow-up** and **Interview** have their own switches. The **Today** row says what still rings today.
- [ ] **Quiet hours** (22:00 to 07:30 unless you change them): only your own reminders ring; the rest wait in the bell.
- [ ] Close the app and wait for the next real reminder, to confirm delivery with the app closed. Note which devices work.

## Rumi

- [ ] Settings → Rumi: the **Monthly AI limit** (none unless you set one), **Ask before changing anything** (off: small changes happen at once, each with a receipt and Undo), **How Rumi speaks**, **Talk to Rumi** (choose Hindi and Hinglish if you speak them), and the **Round button** (Off, Left or Right).
- [ ] Ask Rumi from the menu, the round button, or ⌘/ (Ctrl+/).

## Google Calendar (optional)

- [ ] Settings → **Google Calendar** → **Connect**, approve the limited permission, and check that a **Silsila** calendar appears on your phone. Silsila reads and writes only that calendar.
- [ ] ⋯ → **What to sync**: untick the kinds you do not want in Google.

## The week's rhythm

- [ ] Each day on **Home**: Start a goal, Done when it is done, "Did something else" for work that was not on the list. **Close the day** opens from 17:00.
- [ ] Each Sunday from 17:00 on **Progress**: **Close the week**. Carry or drop the open goals, answer two questions, set next week's goals. With Google Calendar connected, next week appears there shortly after.

## Safety habits

- [ ] Settings → Data → **Download my data** once, to see what it holds (no credentials).
- [ ] Settings → Data shows **Needs attention** only when the database, its session time zone or the schema needs you; the line also says when the reminder job and the calendar sync last ran. `/api/health` reports the same, scheduled jobs included.
- [ ] Confirm the operator's backup schedule ran and a restore was verified ([backup and restore](../engineering/backup-restore.md)).
- [ ] Sign out on shared computers.

## Roadmap as your tracker

Roadmap holds your study streams: each roadmap is a section that opens to its parts, and the Current study banner names the roadmap in use and its next item, with Start. Find an item searches every roadmap. Each item is one row: Start (a timed session through Focus), **Done**, **Copy prompt** with its follow-ups (paste it into Claude or ChatGPT and study there), and ⋯ for Ask Rumi, Add to this week, Asked in an interview, Edit and Remove. Copying the prompt never starts or finishes an item.

Revision on a roadmap is your switch: the roadmap's ⋯ → **Revise items after Done** (off by default; also in Edit roadmap). With it on, Done gives the item three revision days, +3, +7 and +14 from that day, and turning it on gives the items already done their days from when they were done; you mark each one yourself, in any order. What is due is in Roadmap's Due list (`/roadmap#due`), with **Quiz me**. Turn the **Revision** reminder on in Settings → Reminders to hear about it.

DSA problems live in Practice. A problem's **How did it go?** records the attempt (On my own, With hints, Needed the solution); the first attempt starts the same +3, +7, +14 ladder, which you set from the problem's page.
