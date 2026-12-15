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
