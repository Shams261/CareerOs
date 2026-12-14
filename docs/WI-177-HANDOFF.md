# WI-177 handoff: the sign-in page says where the password goes

Branch `feat/wi-177-login-clarity`, 2026-12-14. No migration. **Live:** merged as `466abf8` on 2026-12-14, Render's deploy `success`. The owner requested the review the same day.

## 1. Why

On 2026-12-14 Chrome showed the owner "Dangerous site" for usesilsila.me. With the domain verified in Google Search Console (a TXT record at Namecheap), Security issues reads "Deceptive pages", with no sample URL. The code has nothing deceptive in it:

- the one sign-in page, `/login`, has no password field;
- its button sends you to Google's own OAuth page (`https://accounts.google.com/o/oauth2/v2/auth`, `GOOGLE_OAUTH_AUTH_URL`);
- the callback checks Google's issuer.

It reads as an automatic classifier's false positive: a new site that went public on 2026-12-13, with "Sign in" and "Continue with Google".

## 2. What changed

Under Continue with Google on `/login`, two plain lines:

- "You'll sign in on Google's own page, accounts.google.com. Silsila never asks for or sees your password."
- "Silsila is a personal app in early access: sign-in is for its owner only."

The landing journey checks the first line once Sign in is pressed.

The week-draft journey waits for Goal to load before it asks whether Prepare is there. On Monday 2026-12-14 it asked while Goal was still loading and read the missing button as a Sunday's; on the Sunday before, the race was hidden.

## 3. The owner's step after it is live

Search Console → Security issues → "Finished fixing?" → **Request review**, with this text (or the owner's own words):

> Silsila (usesilsila.me) is my own personal productivity app. Its only sign-in page, /login, shows no password field: its single button redirects to Google's official OAuth page (accounts.google.com), and the app never collects or sees passwords or payment details. Sign-in is limited to the owner. I have added text on the sign-in page that says this plainly. There is no downloadable software on the site. Please review the deceptive-pages flag; I believe it is a false positive.

Google usually answers within one to three days. Until then Chrome keeps the warning.
