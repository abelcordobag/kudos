import { and, eq, isNull, sum } from 'drizzle-orm'
import { RedemptionStatus } from '@/lib/core/redemption/domain/redemption'
import type { PointsTotals } from '@/lib/core/redemption/domain/points'
import type { PointsLedger } from '@/lib/core/redemption/ports/PointsLedger'
import { InfrastructureError } from '@/lib/core/shared/errors'
import type { UserId } from '@/lib/core/shared/ids'
import { err, ok, type Result } from '@/lib/core/shared/result'
import type { KudosDatabase } from '@/lib/infra/shared/db/connection'
import { kudos, redemptions } from '@/lib/infra/shared/db/schema'

/**
 * Received, reserved and spent points, summed from kudos and redemptions in
 * one read transaction so the three figures are from the same moment.
 * Redemptions are never deleted (a rejection is a status), so every row counts.
 */
export class DrizzlePointsLedger implements PointsLedger {
  constructor(private readonly db: KudosDatabase) {}

  async totalsFor(userId: UserId): Promise<Result<PointsTotals, InfrastructureError>> {
    try {
      return ok(
        this.db.transaction((tx) => {
          const received = tx
            .select({ total: sum(kudos.points) })
            .from(kudos)
            .where(and(isNull(kudos.deletedAt), eq(kudos.receiverId, userId)))
            .get()?.total
          const byStatus = (status: RedemptionStatus) =>
            Number(
              tx
                .select({ total: sum(redemptions.points) })
                .from(redemptions)
                .where(and(eq(redemptions.userId, userId), eq(redemptions.status, status)))
                .get()?.total ?? 0,
            )
          return { received: Number(received ?? 0), reserved: byStatus(RedemptionStatus.Pending), spent: byStatus(RedemptionStatus.Approved) }
        }),
      )
    } catch (cause) {
      return err(new InfrastructureError('Could not sum the points', cause))
    }
  }
}
