import { and, eq, isNull, sum } from 'drizzle-orm'
import type { PointsTotals } from '@/lib/core/redemption/domain/points'
import { RedemptionStatus } from '@/lib/core/redemption/domain/redemption'
import type { UserId } from '@/lib/core/shared/ids'
import type { KudosDatabase } from '@/lib/infra/shared/db/connection'
import { kudos, redemptions } from '@/lib/infra/shared/db/schema'

/** The database or an open transaction: anything that can select. */
export type PointsReader = Pick<KudosDatabase, 'select'>

/**
 * Received, reserved and spent points of one person, summed from records.
 * Shared by the ledger (reads) and by the redemption writes, which call it
 * inside their transaction, so both sum the same way. Received counts every
 * active kudo, all time; redemptions are never deleted, so every row counts.
 */
export const sumPointsTotals = (db: PointsReader, userId: UserId): PointsTotals => {
  const received = db
    .select({ total: sum(kudos.points) })
    .from(kudos)
    .where(and(isNull(kudos.deletedAt), eq(kudos.receiverId, userId)))
    .get()?.total
  const byStatus = (status: RedemptionStatus) =>
    Number(
      db
        .select({ total: sum(redemptions.points) })
        .from(redemptions)
        .where(and(eq(redemptions.userId, userId), eq(redemptions.status, status)))
        .get()?.total ?? 0,
    )
  return { received: Number(received ?? 0), reserved: byStatus(RedemptionStatus.Pending), spent: byStatus(RedemptionStatus.Approved) }
}
