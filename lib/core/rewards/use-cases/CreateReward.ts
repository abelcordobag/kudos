import { AuditAction, type AuditLog, outcomeOf } from '../../shared/audit'
import type { Clock } from '../../shared/clock'
import { type InfrastructureError, UnauthorizedError, type ValidationError } from '../../shared/errors'
import type { IdentityProvider } from '../../shared/identity'
import type { UserId } from '../../shared/ids'
import { err, type Result } from '../../shared/result'
import { EXAMPLE_REWARD_LABEL, type Reward, type RewardFieldsInput, validateRewardFields } from '../domain/reward'
import type { RewardPolicy } from '../ports/RewardPolicy'
import type { RewardRepository } from '../ports/RewardRepository'

export type CreateRewardError = UnauthorizedError | ValidationError | InfrastructureError

/** Adds a reward to the catalog, labelled as an example. Only the whitelisted fields are stored. */
export class CreateReward {
  constructor(
    private readonly identity: IdentityProvider,
    private readonly policy: RewardPolicy,
    private readonly rewards: RewardRepository,
    private readonly clock: Clock,
    private readonly audit: AuditLog,
  ) {}

  async execute(input: RewardFieldsInput): Promise<Result<Reward, CreateRewardError>> {
    let actorId: UserId | null = null
    const result = await this.create(input, (id) => (actorId = id))
    await this.audit.record({
      actorId,
      action: AuditAction.CreateReward,
      targetId: result.ok ? result.value.id : null,
      outcome: outcomeOf(result),
      at: this.clock.now(),
    })
    return result
  }

  private async create(input: RewardFieldsInput, identified: (id: UserId) => void): Promise<Result<Reward, CreateRewardError>> {
    const caller = await this.identity.current()
    if (!caller.ok) return caller
    identified(caller.value.id)
    if (!this.policy.can(caller.value, 'manageRewards')) return err(new UnauthorizedError('Only an admin can manage rewards'))

    const fields = validateRewardFields(input)
    if (!fields.ok) return fields
    // The catalog must never read as a promise: every new reward is framed as an example.
    return this.rewards.create(fields.value, EXAMPLE_REWARD_LABEL, this.clock.now())
  }
}
