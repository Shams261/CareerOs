import Link from 'next/link';
import type { Metadata } from 'next';
import { BrandLogo } from '@/components/brand';
import { privacyContact } from '@/lib/env';
import { currentSession } from '@/server/session';
import { linkProps } from '@/components/ui/button-class';
import { CARD, EYEBROW, ui } from '@/components/ui/classes';
import { cn } from '@/lib/utils';

/**
 * The page as one readable column. Its paragraphs and list items share one size and spacing,
 * the eyebrow's and the date's included, as they always have.
 */
const POLICY =
  'look:mx-auto look:my-0 look:w-[min(760px,100%)] look:px-11 look:py-10 look:text-left look:leading-[1.6] look:phone:px-[18px] look:phone:py-6 look:[&_h1]:mx-0 look:[&_h1]:mt-1 look:[&_h1]:mb-0.5 look:[&_h2]:mx-0 look:[&_h2]:mt-7 look:[&_h2]:mb-2 look:[&_h2]:text-[19px] look:[&_p]:mx-0 look:[&_p]:mt-0 look:[&_p]:mb-3 look:[&_p]:text-[15px] look:[&_li]:mx-0 look:[&_li]:mt-0 look:[&_li]:mb-3 look:[&_li]:text-[15px] look:[&_ul]:mx-0 look:[&_ul]:mt-0 look:[&_ul]:mb-3 look:[&_ul]:pl-5 look:[&_code]:rounded-[4px] look:[&_code]:bg-subtle look:[&_code]:px-[5px] look:[&_code]:py-px look:[&_code]:text-[13px]';

export const metadata: Metadata = {
  title: 'Privacy',
  description:
    'What Silsila stores, what it asks Google for, and how to remove it.',
  robots: { index: true, follow: false },
};

/** Published for the Google OAuth consent screen; readable signed out, no personal data. */
export default async function Privacy() {
  const signedIn = !!(await currentSession());
  const contact = privacyContact();
  return (
    <article className={ui(CARD, POLICY)} aria-labelledby="privacy-heading">
      {!signedIn && (
        <p>
          <Link prefetch={false} href="/login" aria-label="Silsila sign-in">
            <BrandLogo />
          </Link>
        </p>
      )}
      <p className={EYEBROW}>Silsila · usesilsila.me</p>
      <h1 id="privacy-heading">Privacy</h1>
      <p className="look:text-meta">Last updated 2 November 2026</p>
      <p>
        Silsila is a personal execution system run by one person for their own
        use: it turns routines into a dated plan, records what happened, tracks
        study revision and job applications, and can mirror planned blocks into
        a Google calendar. There are no other users and no accounts to create.
        This page says what Silsila stores, what it asks Google for, and how
        that data is removed.
      </p>

      <h2>Signing in with Google</h2>
      <p>
        Silsila signs in with Google using the <code>openid</code> and{' '}
        <code>email</code> scopes. Google tells Silsila the email address of the
        account that signed in; Silsila checks it against the one owner email it
        is configured with and refuses every other account without storing
        anything about it. No Google access token or refresh token is kept for
        sign-in. A successful sign-in creates a server-side session row holding
        a hashed token, the browser&rsquo;s user agent and timestamps; the
        browser keeps one HTTP-only cookie for 30 days, revoked on sign-out.
      </p>

      <h2>Google Calendar (optional)</h2>
      <p>
        If the owner connects Google Calendar, Silsila asks for the{' '}
        <code>calendar.app.created</code> scope. That scope lets Silsila create
        one calendar of its own and read, add, change and delete events only in
        that calendar; it cannot see any other calendar in the account. Silsila
        writes its planned blocks there, reads changes the owner makes to those
        events, and never touches events it did not create. The refresh token
        Google returns is stored encrypted (AES-256-GCM) and is used only to
        sync that calendar. &ldquo;Disconnect&rdquo; in Settings deletes the
        token; removing Silsila under Google Account &rarr; Security &rarr;
        Third-party connections has the same effect.
      </p>
      <p>
        Silsila&rsquo;s use of information received from Google APIs adheres to
        the{' '}
        <a
          {...linkProps()}
          href="https://developers.google.com/terms/api-services-user-data-policy"
          target="_blank"
          rel="noopener noreferrer"
        >
          Google API Services User Data Policy
        </a>
        , including the Limited Use requirements. Google data is used only to
        provide the calendar mirror the owner asked for; it is never sold,
        shared, used for advertising, or read by a person other than the owner.
      </p>

      <h2>What Silsila stores</h2>
      <ul>
        <li>
          Routines, dated plans, planned blocks and recorded sessions, daily
          check-ins, weekly reviews and priorities, goals and roadmaps.
        </li>
        <li>
          Practice problems and attempts, learning topics and activities, all
          written by the owner.
        </li>
        <li>
          Job applications and interview rounds, including notes the owner
          writes about companies, contacts, compensation and reflections.
        </li>
        <li>
          Reminder preferences, the Web Push subscriptions of devices the owner
          enabled, and reminders delivered to the in-app inbox.
        </li>
        <li>
          Revision cards the owner keeps from Grill Me, and a ledger of each AI
          request with its model, token counts and cost. No Grill Me or Listen
          prompt or answer text is stored.
        </li>
        <li>
          Ask Rumi conversations (the owner&rsquo;s questions and Rumi&rsquo;s
          answers) and the &ldquo;Rumi knows&rdquo; lines: the ones the owner
          writes, and the ones Rumi keeps after an answer from the owner&rsquo;s
          own messages (never from notes or reflections), each with its kind and
          the day it lapses. They can be deleted one by one or all at once, the
          notes can be switched off, and they are in the export. What the
          assistant read to answer is not stored.
        </li>
        <li>
          Interview prep docs Rumi writes for an application, with the web
          sources they cite. They can be deleted and are in the export.
        </li>
        <li>
          Two cookies: the session cookie above and a theme preference. No
          analytics, advertising or tracking cookies.
        </li>
      </ul>
      <p>
        Everything above is the owner&rsquo;s own material. Server logs use a
        fixed vocabulary and never contain tokens, notes, contacts, reflections
        or email bodies.
      </p>

      <h2>Where it lives and who can see it</h2>
      <p>
        The application runs on Render (United States) and the database on
        Supabase (Canada), each under its own terms. A scheduler service calls
        two protected endpoints to deliver reminders and run calendar sync; it
        receives no personal data. Google receives only the calendar events
        Silsila writes to its own calendar and the push messages it delivers
        through the browser&rsquo;s push service.
      </p>
      <p>
        Grill Me (optional) sends a roadmap item&rsquo;s title, scope,
        &ldquo;done when&rdquo; line and reference names, only the ones the
        owner ticks and sees before sending, through OpenRouter to Claude Haiku
        5.5 on Google Vertex AI, using an endpoint with zero data retention and
        no fallback to another provider. Listen sends an item&rsquo;s title,
        scope and &ldquo;done when&rdquo; line with short passages Silsila
        fetched, when the owner presses it, from the item&rsquo;s own links on a
        fixed list of documentation and guide sites; those sites see an ordinary
        request from Silsila&rsquo;s server and nothing about the owner.
      </p>
      <p>
        Ask Rumi (optional) sends, on the same endpoint and only when the owner
        asks a question, that question, the last messages of the conversation,
        the &ldquo;Rumi knows&rdquo; lines, and compact summaries Rumi reads
        from the owner&rsquo;s records: the schedule (study and job goals and
        the goals the owner added by name; other routine blocks only as
        &ldquo;busy&rdquo;), recorded minutes per kind, roadmaps with Study AI
        on, practice confidence and recent attempts, and active applications
        with upcoming rounds and their prep item titles. Notes, check-in notes,
        interview reflections, compensation, contacts, interviewer names and job
        descriptions are never sent. When the owner asks for it, Rumi makes
        three small changes itself (a note in the owner&rsquo;s words, one block
        in free time this week, a rest day), two in one answer at most, each
        with an Undo under the answer. Bigger changes (moving or deleting a
        study block, an application&rsquo;s stage, a practice attempt, a draft
        of a day&rsquo;s review the owner edits) come as cards that only the
        owner&rsquo;s press applies, after Silsila checks the record has not
        changed since. When the owner turns on &ldquo;Rumi writes the
        lines&rdquo; under Study nudges, the same endpoint writes one short line
        for the morning, the afternoon and the evening from those same
        summaries, once each; the line is shown on Today and in the inbox, the
        lock screen only ever carries a general sentence and, on some devices, a
        fixed picture of Rumi, and a line that fails Silsila&rsquo;s checks is
        replaced by the fixed text. On a press in Weekly review, the same
        endpoint writes two sentences on the week from its schedule and recorded
        minutes; they are kept only if the owner presses Keep.
      </p>
      <p>
        Voice (optional, off until the owner consents in Settings → Voice) uses
        the browser&rsquo;s own speech recognition to turn speech into text in
        Rumi&rsquo;s composer: Chrome sends the audio to Google and Safari to
        Apple, outside Silsila&rsquo;s zero-retention AI rule. Nothing is sent
        to Rumi until the owner presses Send, and then only the text; in Talk,
        which the owner starts with a tap, what was heard is shown for two
        seconds and then sent unless the owner presses Edit or Stop. Silsila
        keeps no audio and no transcript, only that a message came by voice and
        whether it was edited. Replies and Rumi&rsquo;s line are read aloud by
        the device&rsquo;s own voice when the owner asks.
      </p>
      <p>
        Prepare with Rumi (optional) researches an application&rsquo;s interview
        on the web when the owner presses it. Up to six searches go through the
        same endpoint&rsquo;s web search, run by Exa, a third party without a
        zero-retention promise; each search is only the company, the role and a
        round type, such as &ldquo;Northwind Backend Engineer system design
        interview questions&rdquo;, never anything the owner wrote. The doc is
        then written on the zero-retention endpoint from what the searches
        found, the upcoming rounds, and the titles of roadmap items (Study AI
        on) and practice problems; the job description is sent only when the
        owner ticks it. When the owner pastes an interview invite and ticks
        &ldquo;Send the invite text&rdquo;, one call on the zero-retention
        endpoint reads it for the rounds and topics it names; the invite is not
        stored, the topics come only from a fixed list of interview words, and
        then up to eight searches run with those words. Nothing is shared with
        anyone else, and nothing is sold.
      </p>

      <h2>Keeping and removing data</h2>
      <p>
        Data is kept for as long as the owner uses Silsila. A few records the
        app keeps for itself are removed once a day when they are old: sign-in
        sessions 30 days after they expired or were signed out, reminders the
        owner has read 180 days after they were due, and the AI usage ledger
        after 400 days. Settings offers a JSON export of every record (without
        credentials or device keys), disconnecting Google Calendar, and
        disabling push on a device. Because there is one owner, deleting the
        workspace means deleting the database, which the owner can do at any
        time; Google access can be revoked from the Google account at any time.
      </p>

      <h2>Security</h2>
      <p>
        Everything is served over HTTPS with a strict content security policy.
        Sessions are server-side rows, cookies are HTTP-only and same-site, the
        calendar token is encrypted at rest, and the scheduler endpoints require
        a secret. A full description is kept with the source code.
      </p>

      <h2>Changes and contact</h2>
      <p>
        If this page changes, the date at the top changes with it. Questions
        about this policy or the data go to{' '}
        <a {...linkProps()} href={`mailto:${contact}`}>
          {contact}
        </a>
        .
      </p>
      <p>
        {signedIn ? (
          <Link prefetch={false} {...linkProps()} href="/settings">
            Back to Settings
          </Link>
        ) : (
          <Link prefetch={false} {...linkProps()} href="/login">
            Sign in
          </Link>
        )}
      </p>
    </article>
  );
}
