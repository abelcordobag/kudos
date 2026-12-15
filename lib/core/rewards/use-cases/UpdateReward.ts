import { AuditAction, type AuditLog, outcomeOf } from '../../shared/audit'
import type { Clock } from '../../shared/clock'
import { type InfrastructureError, type NotFoundError, UnauthorizedError, type ValidationError } from '../../shared/errors'
import type { IdentityProvider } from '../../shared/identity'
import type { RewardId, UserId } from '../../shared/ids'
import { err, type Result } from '../../shared/result'
import { type Reward, type RewardFieldsInput, validateRewardFields } from '../domain/reward'
import type { RewardPolicy } from '../ports/RewardPolicy'
import type { RewardRepository } from '../ports/RewardRepository'

export interface UpdateRewardInput {
  readonly rewardId: RewardId
  readonly fields: RewardFieldsInput
}

export type UpdateRewardError = UnauthorizedError | ValidationError | NotFoundError | InfrastructureError

/**
 * Replaces a reward's editable fields. Pending requests keep the cost they
 * reserved; only new requests see the new cost.
 */
export class UpdateReward {
  constructor(
    private readonly identity: IdentityProvider,
    private readonly policy: RewardPolicy,
    private readonly rewards: RewardRepository,
    private readonly clock: Clock,
    private readonly audit: AuditLog,
  ) {}

  async execute(input: UpdateRewardInput): Promise<Result<Reward, UpdateRewardError>> {
    let actorId: UserId | null = null
    const result = await this.update(input, (id) => (actorId = id))
    await this.audit.record({ actorId, action: AuditAction.UpdateReward, targetId: input.rewardId, outcome: outcomeOf(result), at: this.clock.now() })
    return result
  }

  private async update(input: UpdateRewardInput, identified: (id: UserId) => void): Promise<Result<Reward, UpdateRewardError>> {
    const caller = await this.identity.current()
    if (!caller.ok) return caller
    identified(caller.value.id)
    if (!this.policy.can(caller.value, 'manageRewards')) return err(new UnauthorizedError('Only an admin can manage rewards'))

    const fields = validateRewardFields(input.fields)
    if (!fields.ok) return fields
    return this.rewards.update(input.rewardId, fields.value, this.clock.now())
  }
}
