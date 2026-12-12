/** httpOnly cookie carrying encrypted sign-in state + PKCE verifier + nonce between redirects. */
export const LOGIN_COOKIE = 'careeros_login';
/** The path it is set with; the callback deletes it with the same path, or it would outlive the callback (WI-166). */
export const LOGIN_COOKIE_PATH = '/api/auth';
