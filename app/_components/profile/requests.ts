// Pure wording for the person's own redemption requests.
import type { RedemptionDto } from '@/app/_server/redemption'

export type StatusTone = 'pending' | 'approved' | 'rejected'

export const statusOf = (status: string): { readonly label: string; readonly tone: StatusTone } => {
  switch (status) {
    case 'approved':
      return { label: 'Approved', tone: 'approved' }
    case 'rejected':
      return { label: 'Rejected', tone: 'rejected' }
    default:
      return { label: 'Pending approval', tone: 'pending' }
  }
}

/** The line under the reward: HR's note when there is one, else what the status means for the XP. */
export const requestNote = (request: Pick<RedemptionDto, 'status' | 'adminNote' | 'points'>): string => {
  if (request.adminNote) return `Note from HR: ${request.adminNote}`
  switch (request.status) {
    case 'approved':
      return `${request.points} XP spent`
    case 'rejected':
      return `${request.points} XP returned to your balance`
    default:
      return 'XP on hold until HR decides'
  }
}
