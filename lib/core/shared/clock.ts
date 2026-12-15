/**
 * Time is a port. No Date.now() / new Date() inside lib/core: month
 * boundaries, allowance expiry and the daily limit are computed from this, so
 * they can be tested with a fixed clock.
 */
export interface Clock {
  now(): Date
}
