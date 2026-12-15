import { ValidationError } from '../../shared/errors'
import { err, ok, type Result } from '../../shared/result'

/** Default monthly giving allowance per user; an admin can change it. */
export const DEFAULT_MONTHLY_ALLOWANCE = 100

/** Range an admin may set. The upper bound only guards against typos. */
export const MONTHLY_ALLOWANCE_MIN = 0
export const MONTHLY_ALLOWANCE_MAX = 1000

export const validateMonthlyAllowance = (value: number): Result<number, ValidationError> =>
  Number.isInteger(value) && value >= MONTHLY_ALLOWANCE_MIN && value <= MONTHLY_ALLOWANCE_MAX
    ? ok(value)
    : err(
        new ValidationError(
          `The monthly allowance must be a whole number from ${MONTHLY_ALLOWANCE_MIN} to ${MONTHLY_ALLOWANCE_MAX}`,
          'monthlyAllowance',
        ),
      )

/**
 * What a person can still give this month. Unused allowance does not roll
 * over: only kudos given inside the current month count. A lowered allowance
 * never makes it negative.
 */
export const remainingAllowance = (monthlyAllowance: number, givenThisMonth: number): number =>
  Math.max(0, monthlyAllowance - givenThisMonth)
