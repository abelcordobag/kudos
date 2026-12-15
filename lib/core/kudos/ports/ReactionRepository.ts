import type { InfrastructureError, NotFoundError } from '../../shared/errors'
import type { KudoId, UserId } from '../../shared/ids'
import type { Result } from '../../shared/result'
import type { Reaction } from '../domain/kudo'

export interface ReactionToggled {
  /** True if the reaction now exists, false if it was removed. */
  readonly active: boolean
}

export interface ReactionRepository {
  /**
   * Atomically adds the reaction, or soft-deletes it if the user already has
   * it on this kudo. NotFound when the kudo does not exist or is deleted.
   */
  toggle(kudoId: KudoId, userId: UserId, reaction: Reaction, at: Date): Promise<Result<ReactionToggled, NotFoundError | InfrastructureError>>
}
