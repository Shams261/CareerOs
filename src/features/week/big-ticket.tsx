'use client';
import { useEffect, useState } from 'react';
import { Star, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Ticket } from './domain';

/**
 * The ticket a finished Big 3 gives (WI-179, the owner's ask of 2026-12-14: "an acknowledgement,
 * a receipt"). It stamps itself in once, says the facts (the goal, the day, how many of the
 * Big 3 are done), and goes when closed; closed once, it does not come back on this device. The
 * last of three gives the week's ticket. The server shows it for a few minutes after the goal
 * was finished (`ticketFor`), so it is there after Done's refresh and not on a later visit.
 */
export function BigTicket({ ticket }: { ticket: Ticket }) {
  const key = `silsila-ticket:${ticket.goalId}:${ticket.week ? 'week' : 'one'}`;
  const [shown, setShown] = useState(false);
  useEffect(() => {
    let seen = false;
    try {
      seen = sessionStorage.getItem(key) === '1';
    } catch {}
    // Read after the first draw: the server cannot know what this device already closed.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!seen) setShown(true);
  }, [key]);
  // A live region mounted from the start, so the ticket's arrival is said aloud (WI-179
  // review); the ticket itself is a labelled region with its Close.
  const said = ticket.week
    ? 'Week complete: all three of this week’s Big 3 are done.'
    : `Big 3 done: ${ticket.title}.`;
  const close = () => {
    try {
      sessionStorage.setItem(key, '1');
    } catch {}
    setShown(false);
  };
  return (
    <>
      <p role="status" className="sr-only">
        {shown ? said : ''}
      </p>
      {shown && <TicketCard ticket={ticket} close={close} />}
    </>
  );
}

function TicketCard({ ticket, close }: { ticket: Ticket; close: () => void }) {
  return (
    <section
      aria-label={ticket.week ? 'This week’s ticket' : 'Big 3 ticket'}
      className={cn(
        'relative mx-auto my-4 flex max-w-xl items-stretch overflow-hidden rounded-lg border-2 border-outline bg-[var(--gold-soft)] [box-shadow:var(--shadow-poster)]',
        'motion-safe:animate-[ticket-stamp_.6s_var(--motion-easing)_both]',
      )}
    >
      <div className="grid w-20 flex-none place-items-center border-r-2 border-dashed border-outline bg-[var(--gold)] phone:w-14">
        <Star
          size={34}
          aria-hidden="true"
          className="fill-[var(--surface)] text-outline"
        />
      </div>
      <div className="min-w-0 flex-1 px-4 py-3">
        <p className="m-0 text-label font-bold tracking-[0.1em] text-meta uppercase">
          {ticket.week ? 'Week complete · Big 3' : 'Big 3 · done'}
        </p>
        <p className="m-0 mt-0.5 font-display text-[24px] leading-tight font-semibold [overflow-wrap:anywhere] phone:text-[20px]">
          {ticket.week ? 'All three of this week’s Big 3' : ticket.title}
        </p>
        <p className="m-0 mt-1 text-row-2 text-ink-2">
          {ticket.week
            ? `Last one: ${ticket.title} · ${ticket.day}`
            : `${ticket.day} · Big 3: ${ticket.done} of ${ticket.of} done`}
        </p>
      </div>
      <button
        type="button"
        onClick={close}
        aria-label="Close the ticket"
        className="m-2 grid size-9 flex-none cursor-pointer place-items-center self-start rounded-md border-0 bg-transparent text-ink-2 hover:bg-subtle"
      >
        <X size={18} aria-hidden="true" />
      </button>
    </section>
  );
}
