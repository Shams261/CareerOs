/**
 * Make Silsila yours (WI-050): the one-time steps from an empty workspace to a real day, each
 * read from the owner's own records, never ticked by hand. Pure; the service loads the facts.
 */
export type SetupFacts = {
  /** An active goal with a target date (the Roadmap's ready line needs it). */
  goalDate: boolean;
  /** Enabled routines. */
  routines: number;
  calendar: 'CONNECTED' | 'REAUTH_REQUIRED' | 'ERROR' | 'DISCONNECTED' | null;
  /** Devices with push on (not revoked). */
  devices: number;
  /** Applications that are not test records. */
  applications: number;
  /** WI-153: Jobs is on (the default); with it off there is no application step. */
  jobs?: boolean;
};

export type SetupStep = {
  key: string;
  title: string;
  done: boolean;
  /** The words on the way there. */
  action: string;
  href: string;
  /** A side panel to open once the page shows its opener. */
  panel?: string;
};

export function setupSteps(f: SetupFacts): SetupStep[] {
  return [
    {
      key: 'goal',
      title: 'Set the date you are aiming for',
      done: f.goalDate,
      action: 'Set date',
      href: '/roadmap',
      panel: 'goals',
    },
    {
      key: 'routines',
      title: 'Add the times you work every week',
      done: f.routines > 0,
      action: 'Add routine',
      href: '/calendar',
      panel: 'routines',
    },
    {
      key: 'calendar',
      title:
        f.calendar &&
        f.calendar !== 'CONNECTED' &&
        f.calendar !== 'DISCONNECTED'
          ? 'Reconnect Google Calendar'
          : 'Connect Google Calendar',
      done: f.calendar === 'CONNECTED',
      action: 'Connect',
      href: '/settings#calendar',
    },
    {
      key: 'push',
      title: 'Turn on notifications on your phone',
      done: f.devices > 0,
      action: 'Turn on',
      href: '/settings#reminders',
    },
    {
      key: 'jobs',
      title: 'Add a real application',
      done: f.applications > 0,
      action: 'Add',
      href: '/jobs',
    },
  ].filter((s) => s.key !== 'jobs' || f.jobs !== false);
}

/** "3 of 5 done"; the card leaves once every step is done. WI-153: no study-kinds step (kinds come from use). */
export const setupLine = (steps: SetupStep[]) =>
  `${steps.filter((s) => s.done).length} of ${steps.length} done`;
export const setupComplete = (steps: SetupStep[]) => steps.every((s) => s.done);
/** Steps left before the card leaves Today for Settings (WI-141): a nearly done list is quiet. */
const SETUP_TODAY_MIN_LEFT = 3;
export const setupOnToday = (steps: SetupStep[]) =>
  steps.filter((s) => !s.done).length >= SETUP_TODAY_MIN_LEFT;
