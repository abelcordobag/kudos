import { AuditAction, type AuditLog, outcomeOf } from '../../shared/audit'
import type { Clock } from '../../shared/clock'
import { ConflictError, type InfrastructureError, NotFoundError, UnauthorizedError } from '../../shared/errors'
import type { IdentityProvider } from '../../shared/identity'
import type { RewardId, UserId } from '../../shared/ids'
import { err, type Result } from '../../shared/result'
import { InsufficientBalanceError } from '../domain/errors'
import type { Redemption } from '../domain/redemption'
import type { RedemptionPolicy } from '../ports/RedemptionPolicy'
import type { RedemptionRepository } from '../ports/RedemptionRepository'

/** The whole input. The requester is never part of it: it is the caller. The cost comes from the reward, never from the input. */
export interface RequestRedemptionInput {
  readonly rewardId: RewardId
}

export type RequestRedemptionError = UnauthorizedError | NotFoundError | ConflictError | InsufficientBalanceError | InfrastructureError

/**
 * Asks for a reward: reserves its cost (reserved goes up, available goes
 * down, spent is unchanged) and one unit of a stocked reward, in one
 * transaction. Every attempt is audited against the reward id.
 */
export class RequestRedemption {
  constructor(
    private readonly identity: IdentityProvider,
    private readonly policy: RedemptionPolicy,
    private readonly redemptions: RedemptionRepository,
    private readonly clock: Clock,
    private readonly audit: AuditLog,
  ) {}

  async execute(input: RequestRedemptionInput): Promise<Result<Redemption, RequestRedemptionError>> {
    let actorId: UserId | null = null
    const result = await this.request(input, (id) => (actorId = id))
    await this.audit.record({
      actorId,
      action: AuditAction.RequestRedemption,
      targetId: result.ok ? result.value.id : input.rewardId,
      outcome: outcomeOf(result),
      at: this.clock.now(),
    })
    return result
  }

  private async request(input: RequestRedemptionInput, identified: (id: UserId) => void): Promise<Result<Redemption, RequestRedemptionError>> {
    const caller = await this.identity.current()
    if (!caller.ok) return caller
    identified(caller.value.id)
    if (!this.policy.can(caller.value, 'requestRedemption')) return err(new UnauthorizedError('Not allowed to redeem rewards'))

    const reserved = await this.redemptions.reserve({ userId: caller.value.id, rewardId: input.rewardId, requestedAt: this.clock.now() })
    if (reserved.ok) return reserved

    const failure = reserved.error
    if (failure._tag !== 'ReserveRefused') return err(failure)
    switch (failure.reason) {
      case 'rewardNotFound':
        return err(new NotFoundError('That reward does not exist'))
      case 'rewardInactive':
        return err(new ConflictError('That reward is not available right now'))
      case 'outOfStock':
        return err(new ConflictError('That reward is out of stock'))
      case 'insufficientBalance':
        return err(new InsufficientBalanceError(`You have ${failure.available} points available`, failure.available))
    }
  }
}
