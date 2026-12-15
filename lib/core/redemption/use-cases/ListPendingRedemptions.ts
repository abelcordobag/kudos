import { type InfrastructureError, UnauthorizedError } from '../../shared/errors'
import type { IdentityProvider } from '../../shared/identity'
import { err, type Result } from '../../shared/result'
import type { Redemption } from '../domain/redemption'
import type { RedemptionPolicy } from '../ports/RedemptionPolicy'
import type { RedemptionRepository } from '../ports/RedemptionRepository'

/** Everyone's pending requests, oldest first, for the admin who decides them. */
export class ListPendingRedemptions {
  constructor(
    private readonly identity: IdentityProvider,
    private readonly policy: RedemptionPolicy,
    private readonly redemptions: RedemptionRepository,
  ) {}

  async execute(): Promise<Result<readonly Redemption[], UnauthorizedError | InfrastructureError>> {
    const caller = await this.identity.current()
    if (!caller.ok) return caller
    if (!this.policy.can(caller.value, 'listPendingRedemptions')) return err(new UnauthorizedError('Only an admin can see pending requests'))
    return this.redemptions.listPending()
  }
}
