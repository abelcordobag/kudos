import type { InfrastructureError } from '../../shared/errors'
import type { RedemptionId, RewardId, UserId } from '../../shared/ids'
import type { Result } from '../../shared/result'
import type { Redemption, RedemptionDecision } from '../domain/redemption'
import type { ReserveRefusal } from '../domain/rules'

export interface NewRedemption {
  readonly userId: UserId
  readonly rewardId: RewardId
  readonly requestedAt: Date
}

export interface RedemptionDecisionInput {
  readonly id: RedemptionId
  readonly decision: RedemptionDecision
  readonly decidedBy: UserId
  readonly note: string | null
  readonly decidedAt: Date
}

/** The reserve rule refused the request (see checkReservation). Nothing was written. */
export type ReserveRefused = { readonly _tag: 'ReserveRefused' } & ReserveRefusal

/** The decision was refused. Nothing was written. */
export interface DecideRefused {
  readonly _tag: 'DecideRefused'
  readonly reason: 'notFound' | 'notPending'
}

/**
 * Redemption requests. Every write is ONE transaction that reads what the rule
 * needs, applies the domain rule and writes, so two concurrent requests can
 * never both spend the same points and available never goes negative. Requests
 * are never deleted: a decision is a status.
 */
export interface RedemptionRepository {
  /**
   * Checks checkReservation against the reward and the person's totals, then
   * inserts a pending request for the reward's current cost and takes one
   * unit of a stocked reward.
   */
  reserve(request: NewRedemption): Promise<Result<Redemption, ReserveRefused | InfrastructureError>>
  /**
   * Decides a pending request (canDecide). Approving moves its points from
   * reserved to spent; rejecting releases them and gives a stocked reward its
   * unit back. Both store the note.
   */
  decide(input: RedemptionDecisionInput): Promise<Result<Redemption, DecideRefused | InfrastructureError>>
  /** The person's own requests, newest first. */
  listByUser(userId: UserId): Promise<Result<readonly Redemption[], InfrastructureError>>
  /** Everyone's pending requests, oldest first. */
  listPending(): Promise<Result<readonly Redemption[], InfrastructureError>>
}
