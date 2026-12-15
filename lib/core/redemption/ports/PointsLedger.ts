import type { InfrastructureError } from '../../shared/errors'
import type { UserId } from '../../shared/ids'
import type { Result } from '../../shared/result'
import type { PointsTotals } from '../domain/points'

/**
 * Sums of a person's points, read from kudos and redemptions. Soft-deleted
 * kudos do not count. Read-only: the writes that move points are in
 * RedemptionRepository, which sums the same way inside its transactions.
 */
export interface PointsLedger {
  totalsFor(userId: UserId): Promise<Result<PointsTotals, InfrastructureError>>
}
