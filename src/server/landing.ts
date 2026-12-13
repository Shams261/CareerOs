/**
 * The request header the proxy sets for `/` (WI-175): the root layout draws the landing page
 * without the app's shell, signed in too. Set by the proxy alone; a visitor's own is replaced.
 */
export const LANDING_HEADER = 'x-silsila-landing';
