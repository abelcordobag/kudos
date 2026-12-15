import { KUDOS_PER_RECEIVER_PER_DAY_MAX } from '@/lib/core/kudos/domain/kudo'

export interface ActionError {
  readonly tag: string
  readonly message: string
  readonly field?: string
}

export interface UiMessage {
  readonly text: string
  /** The session is gone: the UI shows a link to /login. */
  readonly signIn?: boolean
  /** Which form field the message belongs to, when there is one. */
  readonly field?: string
}

/**
 * Maps a server action's error tag to what the person reads. The server
 * decided; this only words it. Messages from Validation and AllowanceExceeded
 * are written by our use-cases (they carry the field or the points left).
 */
export function messageFor(error: ActionError): UiMessage {
  switch (error.tag) {
    case 'Validation':
      return { text: error.message, ...(error.field !== undefined && { field: error.field }) }
    case 'SelfKudo':
      return { text: "You can't give kudos to yourself.", field: 'receiverId' }
    case 'DailyLimitReached':
      return { text: `You've reached ${KUDOS_PER_RECEIVER_PER_DAY_MAX} kudos to this person today. Try again tomorrow.`, field: 'receiverId' }
    case 'AllowanceExceeded':
      return { text: `Not enough allowance: ${error.message}.`, field: 'points' }
    case 'NotFound':
      return { text: 'That is no longer available. Refresh the page and try again.' }
    case 'Unauthorized':
      return { text: 'Your session has ended.', signIn: true }
    default:
      return { text: 'Something went wrong. Please try again.' }
  }
}
