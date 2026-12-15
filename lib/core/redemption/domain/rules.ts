import { ValidationError } from '../../shared/errors'
import { err, ok, type Result } from '../../shared/result'
import { availablePoints, type PointsTotals } from './points'
import { ADMIN_NOTE_MAX_LENGTH, RedemptionStatus } from './redemption'

/**
 * The redemption rules, as pure functions. The storage adapter runs them
 * inside the same transaction that writes, so the check and the write see
 * the same data (see DrizzleRedemptionRepository).
 */

/** What the reserve rule needs to know about a reward. Null when it does not exist. */
export interface RewardSnapshot {
  readonly cost: number
  readonly active: boolean
  readonly deleted: boolean
  /** Units left; null means unlimited. */
  readonly stock: number | null
}

/** Why a request cannot reserve points. */
export type ReserveRefusal =
  | { readonly reason: 'rewardNotFound' }
  | { readonly reason: 'rewardInactive' }
  | { readonly reason: 'outOfStock' }
  | { readonly reason: 'insufficientBalance'; readonly available: number }

/**
 * May the person reserve this reward now? A missing or soft-deleted reward is
 * not found; an inactive one or one with no stock left is a conflict; the cost
 * must fit in available = received − reserved − spent.
 */
export const checkReservation = (reward: RewardSnapshot | null, totals: PointsTotals): ReserveRefusal | null => {
  if (reward === null || reward.deleted) return { reason: 'rewardNotFound' }
  if (!reward.active) return { reason: 'rewardInactive' }
  if (reward.stock !== null && reward.stock <= 0) return { reason: 'outOfStock' }
  const available = availablePoints(totals)
  if (reward.cost > available) return { reason: 'insufficientBalance', available }
  return null
}

/** A reserved request holds one unit of a stocked reward. */
export const stockAfterReserve = (stock: number | null): number | null => (stock === null ? null : stock - 1)

/** A rejected request gives its unit back. */
export const stockAfterRejection = (stock: number | null): number | null => (stock === null ? null : stock + 1)

/** Only a pending request can be decided; a decision is final. */
export const canDecide = (status: RedemptionStatus): boolean => status === RedemptionStatus.Pending

/** The optional admin note: trimmed, empty means none, at most ADMIN_NOTE_MAX_LENGTH characters. */
export const validateAdminNote = (raw: string | null | undefined): Result<string | null, ValidationError> => {
  const note = (raw ?? '').trim()
  if (note.length === 0) return ok(null)
  if ([...note].length > ADMIN_NOTE_MAX_LENGTH) {
    return err(new ValidationError(`The note must be at most ${ADMIN_NOTE_MAX_LENGTH} characters`, 'note'))
  }
  return ok(note)
}
