import { AuditAction, type AuditLog, outcomeOf } from '../../shared/audit'
import type { Clock } from '../../shared/clock'
import { type InfrastructureError, type NotFoundError, UnauthorizedError } from '../../shared/errors'
import type { IdentityProvider } from '../../shared/identity'
import type { RewardId, UserId } from '../../shared/ids'
import { err, type Result } from '../../shared/result'
import type { Reward } from '../domain/reward'
import type { RewardPolicy } from '../ports/RewardPolicy'
import type { RewardRepository } from '../ports/RewardRepository'

export interface DeactivateRewardInput {
  readonly rewardId: RewardId
}

export type DeactivateRewardError = UnauthorizedError | NotFoundError | InfrastructureError

/** Takes a reward out of the catalog without deleting it: no new requests, pending ones can still be decided. */
export class DeactivateReward {
  constructor(
    private readonly identity: IdentityProvider,
    private readonly policy: RewardPolicy,
    private readonly rewards: RewardRepository,
    private readonly clock: Clock,
    private readonly audit: AuditLog,
  ) {}

  async execute(input: DeactivateRewardInput): Promise<Result<Reward, DeactivateRewardError>> {
    let actorId: UserId | null = null
    const result = await this.deactivate(input, (id) => (actorId = id))
    await this.audit.record({ actorId, action: AuditAction.DeactivateReward, targetId: input.rewardId, outcome: outcomeOf(result), at: this.clock.now() })
    return result
  }

  private async deactivate(input: DeactivateRewardInput, identified: (id: UserId) => void): Promise<Result<Reward, DeactivateRewardError>> {
    const caller = await this.identity.current()
    if (!caller.ok) return caller
    identified(caller.value.id)
    if (!this.policy.can(caller.value, 'manageRewards')) return err(new UnauthorizedError('Only an admin can manage rewards'))
    return this.rewards.setActive(input.rewardId, false, this.clock.now())
  }
}
