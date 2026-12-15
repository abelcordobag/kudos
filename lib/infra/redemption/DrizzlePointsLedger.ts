import type { PointsTotals } from '@/lib/core/redemption/domain/points'
import type { PointsLedger } from '@/lib/core/redemption/ports/PointsLedger'
import { InfrastructureError } from '@/lib/core/shared/errors'
import type { UserId } from '@/lib/core/shared/ids'
import { err, ok, type Result } from '@/lib/core/shared/result'
import type { KudosDatabase } from '@/lib/infra/shared/db/connection'
import { sumPointsTotals } from './pointsTotals'

/** Received, reserved and spent points, summed in one read transaction so the three figures are from the same moment. */
export class DrizzlePointsLedger implements PointsLedger {
  constructor(private readonly db: KudosDatabase) {}

  async totalsFor(userId: UserId): Promise<Result<PointsTotals, InfrastructureError>> {
    try {
      return ok(this.db.transaction((tx) => sumPointsTotals(tx, userId)))
    } catch (cause) {
      return err(new InfrastructureError('Could not sum the points', cause))
    }
  }
}
