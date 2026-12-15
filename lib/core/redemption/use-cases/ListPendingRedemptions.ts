import { type InfrastructureError, UnauthorizedError } from '../../shared/errors'
import type { IdentityProvider } from '../../shared/identity'
import type { UserId } from '../../shared/ids'
import { err, ok, type Result } from '../../shared/result'
import { availablePoints } from '../domain/points'
import type { PendingRedemption } from '../domain/redemption'
import type { PointsLedger } from '../ports/PointsLedger'
import type { RedemptionPolicy } from '../ports/RedemptionPolicy'
import type { RedemptionRepository } from '../ports/RedemptionRepository'

/**
 * Everyone's pending requests, oldest first, for the admin who decides them,
 * each with what its requester can still redeem besides it.
 */
export class ListPendingRedemptions {
  constructor(
    private readonly identity: IdentityProvider,
    private readonly policy: RedemptionPolicy,
    private readonly redemptions: RedemptionRepository,
    private readonly ledger: PointsLedger,
  ) {}

  async execute(): Promise<Result<readonly PendingRedemption[], UnauthorizedError | InfrastructureError>> {
    const caller = await this.identity.current()
    if (!caller.ok) return caller
    if (!this.policy.can(caller.value, 'listPendingRedemptions')) return err(new UnauthorizedError('Only an admin can see pending requests'))

    const pending = await this.redemptions.listPending()
    if (!pending.ok) return pending

    // One read per requester, however many requests they have pending.
    const available = new Map<UserId, number>()
    const listed: PendingRedemption[] = []
    for (const request of pending.value) {
      let requesterAvailable = available.get(request.requester.id)
      if (requesterAvailable === undefined) {
        const totals = await this.ledger.totalsFor(request.requester.id)
        if (!totals.ok) return totals
        requesterAvailable = availablePoints(totals.value)
        available.set(request.requester.id, requesterAvailable)
      }
      listed.push({ request, requesterAvailable })
    }
    return ok(listed)
  }
}
