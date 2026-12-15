import { type InfrastructureError, UnauthorizedError } from '../../shared/errors'
import type { IdentityProvider } from '../../shared/identity'
import { err, ok, type Result } from '../../shared/result'
import { type PointsBalance, pointsBalance } from '../domain/points'
import type { PointsLedger } from '../ports/PointsLedger'
import type { RedemptionPolicy } from '../ports/RedemptionPolicy'

/** The caller's own points: received (shown as XP), reserved, spent and available to spend. */
export class GetMyPoints {
  constructor(
    private readonly identity: IdentityProvider,
    private readonly policy: RedemptionPolicy,
    private readonly ledger: PointsLedger,
  ) {}

  async execute(): Promise<Result<PointsBalance, UnauthorizedError | InfrastructureError>> {
    const caller = await this.identity.current()
    if (!caller.ok) return caller
    if (!this.policy.can(caller.value, 'readOwnPoints')) return err(new UnauthorizedError('Not allowed to see points'))

    const totals = await this.ledger.totalsFor(caller.value.id)
    return totals.ok ? ok(pointsBalance(totals.value)) : totals
  }
}
