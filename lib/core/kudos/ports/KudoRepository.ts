import type { Interval } from '../../shared/calendar'
import type { InfrastructureError } from '../../shared/errors'
import type { UserId } from '../../shared/ids'
import type { Result } from '../../shared/result'
import type { KudoCategory } from '../domain/kudo'
import type { Kudo, KudoCursor, KudoPage, PublicKudo, TopReceiver } from '../domain/types'

export interface NewKudo {
  readonly senderId: UserId
  readonly receiverId: UserId
  readonly points: number
  readonly message: string
  readonly category: KudoCategory
  readonly createdAt: Date
}

/** Limits computed by the use-case from the Clock, the company time zone and the allowance setting. */
export interface KudoLimits {
  /** The sender's current month in the company time zone. */
  readonly month: Interval
  /** The current day in the company time zone. */
  readonly day: Interval
  readonly monthlyAllowance: number
  readonly maxPerReceiverPerDay: number
}

/** Which limit a kudo would cross. The use-case turns it into a domain error. */
export type KudoLimitCrossed =
  | { readonly _tag: 'LimitCrossed'; readonly limit: 'dailyPerReceiver' }
  | { readonly _tag: 'LimitCrossed'; readonly limit: 'monthlyAllowance'; readonly remaining: number }

export interface KudoListQuery {
  readonly viewerId: UserId
  /** Only kudos this person received. */
  readonly receiverId?: UserId
  /** Only kudos this person gave. */
  readonly senderId?: UserId
  readonly category?: KudoCategory
  readonly limit: number
  readonly before?: KudoCursor
}

/** Kudos storage. Soft-deleted kudos do not exist for any method. */
export interface KudoRepository {
  /**
   * Atomically: counts the sender's kudos to this receiver in `limits.day`,
   * sums the points the sender gave in `limits.month`, and inserts the kudo
   * only if both limits hold. Concurrent calls can never both pass.
   */
  insertWithinLimits(kudo: NewKudo, limits: KudoLimits): Promise<Result<Kudo, KudoLimitCrossed | InfrastructureError>>
  /** Points `senderId` gave inside `month`. */
  givenPoints(senderId: UserId, month: Interval): Promise<Result<number, InfrastructureError>>
  /** Newest first. */
  list(query: KudoListQuery): Promise<Result<KudoPage, InfrastructureError>>
  /** The newest kudo, or null when there is none. No viewer state. */
  latest(): Promise<Result<PublicKudo | null, InfrastructureError>>
  /**
   * Active people by points received inside `month`, most first (ties by
   * name), at most `limit`. People who received nothing are left out.
   */
  topReceivers(month: Interval, limit: number): Promise<Result<readonly TopReceiver[], InfrastructureError>>
}
