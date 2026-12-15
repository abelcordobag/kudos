/**
 * A person's received points and what happened to them. There is no balance
 * column: every figure is recomputed from kudos and redemptions.
 */
export interface PointsTotals {
  /** Points of every active kudo received, all time: received points never expire. */
  readonly received: number
  /** Points held by pending redemption requests. */
  readonly reserved: number
  /** Points of approved redemptions. */
  readonly spent: number
}

export interface PointsBalance extends PointsTotals {
  /** What can still be redeemed. */
  readonly available: number
}

/**
 * The one place the available-points formula lives:
 * available = received − reserved − spent. The redeem rules (reserve,
 * approve, reject) check against this same function.
 */
export const availablePoints = ({ received, reserved, spent }: PointsTotals): number => received - reserved - spent

export const pointsBalance = (totals: PointsTotals): PointsBalance => ({ ...totals, available: availablePoints(totals) })
