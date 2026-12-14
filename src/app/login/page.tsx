import Link from 'next/link';
import { BrandLogo } from '@/components/brand';
import { redirect } from 'next/navigation';
import { currentSession } from '@/server/session';
import { signInAction } from '@/features/auth/actions';
import { authErrorMessage, safeNext } from '@/features/auth/oidc';
import { Button } from '@/components/ui/button';
import { linkProps } from '@/components/ui/button-class';
import { CARD, FORM_MESSAGE, FORM_SUCCESS, ui } from '@/components/ui/classes';
import { cn } from '@/lib/utils';

/** The sign-in card: narrower and taller than a card, centred words, a deeper shadow; its message and button span it. */
const LOGIN_CARD =
  'look:m-0 look:w-[min(520px,100%)] look:px-12 look:py-11 look:text-center look:[box-shadow:var(--shadow-md)] look:phone:px-6 look:phone:py-8 look:[&_[data-ui~=form-message]]:mb-4 look:[&_[data-ui~=form-success]]:mb-4 look:[&_[data-ui~=button]]:w-full';
/** The promise in the display face. */
const HEADING =
  'look:mx-0 look:my-[18px] look:[font-family:var(--font-display),Georgia,serif] look:text-[clamp(36px,5vw,48px)] look:leading-[1.08] look:tracking-[-0.035em]';

export const metadata = { title: 'Sign in' };
export default async function Login({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string; signed_out?: string }>;
}) {
  const q = await searchParams;
  if (await currentSession()) redirect(safeNext(q.next));
  const error = q.error ? authErrorMessage(String(q.error)) : null;
  return (
    <section className={ui(CARD, LOGIN_CARD)} aria-labelledby="login-heading">
      <div className="look:mb-9 look:phone:mb-7">
        <BrandLogo stacked />
      </div>
      <h1 id="login-heading" className={HEADING}>
        <span className="sr-only">Sign in to Silsila. </span>
        Plan once.
        <br />
        Show up daily.
      </h1>
      <p className="look:mx-auto look:mt-0 look:mb-7 look:max-w-[300px] look:text-[14px] look:text-meta">
        A calm system for daily execution and steady progress.
      </p>
      {error && (
        <p role="alert" className={FORM_MESSAGE} data-ui="form-message">
          {error}
        </p>
      )}
      {q.signed_out && (
        <p role="status" className={FORM_SUCCESS} data-ui="form-success">
          You are signed out.
        </p>
      )}
      <form action={signInAction}>
        <input type="hidden" name="next" value={safeNext(q.next)} />
        <Button>Continue with Google</Button>
      </form>
      {/* Where the password goes, said plainly (WI-177): Google's Safe Browsing flagged the
          site as a deceptive page on 2026-12-14; nothing here asks for a password, and the
          button only sends you to Google's own sign-in. */}
      <p className="look:mx-auto look:mt-4 look:mb-0 look:max-w-[340px] look:text-[13px] look:leading-snug look:text-meta">
        You&rsquo;ll sign in on Google&rsquo;s own page, accounts.google.com.
        Silsila never asks for or sees your password.
      </p>
      <p className="look:mx-auto look:mt-2 look:mb-0 look:max-w-[340px] look:text-[13px] look:leading-snug look:text-meta">
        Silsila is a personal app in early access: sign-in is for its owner
        only.
      </p>
      <p className="look:mx-0 look:mt-5 look:mb-7 look:text-[12px] look:text-primary">
        Keep the chain going.
      </p>
      <p className="look:mt-4 look:text-[13px] look:text-meta">
        <Link prefetch={false} {...linkProps()} href="/privacy">
          Privacy
        </Link>
      </p>
    </section>
  );
}
