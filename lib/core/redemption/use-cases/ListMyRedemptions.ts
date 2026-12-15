import { type InfrastructureError, UnauthorizedError } from '../../shared/errors'
import type { IdentityProvider } from '../../shared/identity'
import { err, type Result } from '../../shared/result'
import type { Redemption } from '../domain/redemption'
import type { RedemptionPolicy } from '../ports/RedemptionPolicy'
import type { RedemptionRepository } from '../ports/RedemptionRepository'

/** The caller's own requests, newest first. Nobody can list another person's requests. */
export class ListMyRedemptions {
  constructor(
    private readonly identity: IdentityProvider,
    private readonly policy: RedemptionPolicy,
    private readonly redemptions: RedemptionRepository,
  ) {}

  async execute(): Promise<Result<readonly Redemption[], UnauthorizedError | InfrastructureError>> {
    const caller = await this.identity.current()
    if (!caller.ok) return caller
    if (!this.policy.can(caller.value, 'listOwnRedemptions')) return err(new UnauthorizedError('Not allowed to see redemption requests'))
    return this.redemptions.listByUser(caller.value.id)
  }
}
