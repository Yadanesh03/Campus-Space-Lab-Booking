/**
 * The current time. Every time-dependent rule reads it from here, so tests can move the
 * clock without faking timers for the database driver.
 */
export const clock = {
  now: (): Date => new Date(),
};
