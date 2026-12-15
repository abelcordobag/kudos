import type { RedemptionId, RewardId, UserId } from '../../shared/ids'
import type { RewardType } from '../../rewards/domain/reward'

export const RedemptionStatus = {
  Pending: 'pending',
  Approved: 'approved',
  Rejected: 'rejected',
} as const
export type RedemptionStatus = (typeof RedemptionStatus)[keyof typeof RedemptionStatus]
export const REDEMPTION_STATUSES: readonly RedemptionStatus[] = Object.values(RedemptionStatus)

/** A decision an admin can take on a pending request. */
export type RedemptionDecision = typeof RedemptionStatus.Approved | typeof RedemptionStatus.Rejected

/** Longest admin note on a decision, in characters. */
export const ADMIN_NOTE_MAX_LENGTH = 500

/**
 * A redemption request as the person and the admin see it. `points` is the
 * reward's cost frozen at request time; the reward may since have changed,
 * been deactivated or soft-deleted, and the request still loads.
 */
export interface Redemption {
  readonly id: RedemptionId
  readonly requester: { readonly id: UserId; readonly name: string }
  readonly reward: { readonly id: RewardId; readonly name: string; readonly type: RewardType }
  readonly points: number
  readonly status: RedemptionStatus
  readonly adminNote: string | null
  readonly requestedAt: Date
  readonly decidedAt: Date | null
}

/** A pending request as the admin who decides it sees it. */
export interface PendingRedemption {
  readonly request: Redemption
  /** What the requester can still redeem besides this request (availablePoints). */
  readonly requesterAvailable: number
}

export const isRedemptionStatus = (value: string): value is RedemptionStatus => (REDEMPTION_STATUSES as readonly string[]).includes(value)
