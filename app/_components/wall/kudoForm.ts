import {
  isKudoCategory,
  KUDO_MESSAGE_MAX_LENGTH,
  KUDO_POINTS_MAX,
  KUDO_POINTS_MIN,
} from '@/lib/core/kudos/domain/kudo'

export interface KudoFormValues {
  readonly receiverId: string
  readonly points: number
  readonly category: string
  readonly message: string
}

export type KudoFormErrors = Partial<Record<keyof KudoFormValues, string>>

/** Characters as people count them (code points), like the server does. */
export const characterCount = (text: string) => [...text].length

/**
 * Early checks for usability only, from the same domain constants the server
 * uses. The server's answer is the source of truth; limits that depend on
 * stored data (allowance, daily cap) are left to it.
 */
export function checkKudoForm(values: KudoFormValues): KudoFormErrors {
  const errors: KudoFormErrors = {}
  if (!values.receiverId) errors.receiverId = 'Choose who receives the kudo'
  if (!Number.isInteger(values.points) || values.points < KUDO_POINTS_MIN || values.points > KUDO_POINTS_MAX) {
    errors.points = `Points must be a whole number from ${KUDO_POINTS_MIN} to ${KUDO_POINTS_MAX}`
  }
  if (!isKudoCategory(values.category)) errors.category = 'Choose a category'
  if (values.message.trim().length === 0) errors.message = 'Write a message'
  else if (characterCount(values.message) > KUDO_MESSAGE_MAX_LENGTH) {
    errors.message = `Message must be at most ${KUDO_MESSAGE_MAX_LENGTH} characters`
  }
  return errors
}

export interface KudoPreview {
  readonly points: number
  /** First name of the chosen receiver, or null when nobody is chosen yet. */
  readonly firstName: string | null
  /** Points left to give after this kudo; null when the allowance is unknown. */
  readonly keeps: number | null
  /** The kudo asks for more than what is left (the server will refuse it). */
  readonly overAllowance: boolean
}

/**
 * The live line under the Give kudos form ("+20 XP for Noah · you keep 20
 * points to give"). Display only, from the form and the remaining allowance the
 * server reported; the server decides. Null while the points are not a valid
 * amount, so the line never shows a number the form would reject.
 */
export function kudoPreview(
  values: Pick<KudoFormValues, 'receiverId' | 'points'>,
  recipients: readonly { readonly id: string; readonly name: string }[],
  remaining: number | null,
): KudoPreview | null {
  const { points } = values
  if (!Number.isInteger(points) || points < KUDO_POINTS_MIN || points > KUDO_POINTS_MAX) return null
  const receiver = recipients.find((person) => person.id === values.receiverId)
  const firstName = receiver ? (receiver.name.trim().split(/\s+/)[0] ?? receiver.name) : null
  return {
    points,
    firstName,
    keeps: remaining === null ? null : Math.max(0, remaining - points),
    overAllowance: remaining !== null && points > remaining,
  }
}
