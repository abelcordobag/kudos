import { AuditAction, type AuditLog, outcomeOf } from '../../shared/audit'
import type { Clock } from '../../shared/clock'
import { type InfrastructureError, type NotFoundError, UnauthorizedError } from '../../shared/errors'
import type { IdentityProvider } from '../../shared/identity'
import type { RewardId, UserId } from '../../shared/ids'
import { err, type Result } from '../../shared/result'
import type { RewardPolicy } from '../ports/RewardPolicy'
import type { RewardRepository } from '../ports/RewardRepository'

export interface DeleteRewardInput {
  readonly rewardId: RewardId
}

export type DeleteRewardError = UnauthorizedError | NotFoundError | InfrastructureError

/**
 * Soft-deletes a reward: it leaves the catalog and cannot be requested, but
 * the row stays, so requests that point to it still load and can be decided.
 */
export class DeleteReward {
  constructor(
    private readonly identity: IdentityProvider,
    private readonly policy: RewardPolicy,
    private readonly rewards: RewardRepository,
    private readonly clock: Clock,
    private readonly audit: AuditLog,
  ) {}

  async execute(input: DeleteRewardInput): Promise<Result<void, DeleteRewardError>> {
    let actorId: UserId | null = null
    const result = await this.remove(input, (id) => (actorId = id))
    await this.audit.record({ actorId, action: AuditAction.DeleteReward, targetId: input.rewardId, outcome: outcomeOf(result), at: this.clock.now() })
    return result
  }

  private async remove(input: DeleteRewardInput, identified: (id: UserId) => void): Promise<Result<void, DeleteRewardError>> {
    const caller = await this.identity.current()
    if (!caller.ok) return caller
    identified(caller.value.id)
    if (!this.policy.can(caller.value, 'manageRewards')) return err(new UnauthorizedError('Only an admin can manage rewards'))
    return this.rewards.softDelete(input.rewardId, this.clock.now())
  }
}
