export const RedemptionStatus = {
  Pending: 'pending',
  Approved: 'approved',
  Rejected: 'rejected',
} as const
export type RedemptionStatus = (typeof RedemptionStatus)[keyof typeof RedemptionStatus]
export const REDEMPTION_STATUSES: readonly RedemptionStatus[] = Object.values(RedemptionStatus)
