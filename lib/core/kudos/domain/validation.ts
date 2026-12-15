import { ValidationError } from '../../shared/errors'
import { err, ok, type Result } from '../../shared/result'
import { isKudoCategory, KUDO_MESSAGE_MAX_LENGTH, KUDO_POINTS_MAX, KUDO_POINTS_MIN, type KudoCategory } from './kudo'

export interface KudoFields {
  readonly points: number
  readonly message: string
  readonly category: KudoCategory
}

/** Characters as the database counts them (code points), so an emoji counts once. */
const characterCount = (text: string): number => [...text].length

/** Validates the fields of a new kudo. The message is returned unchanged: it is stored as written. */
export const validateKudoFields = (input: {
  readonly points: number
  readonly message: string
  readonly category: string
}): Result<KudoFields, ValidationError> => {
  if (!Number.isInteger(input.points) || input.points < KUDO_POINTS_MIN || input.points > KUDO_POINTS_MAX) {
    return err(new ValidationError(`Points must be a whole number from ${KUDO_POINTS_MIN} to ${KUDO_POINTS_MAX}`, 'points'))
  }
  if (input.message.trim().length === 0) return err(new ValidationError('Message is required', 'message'))
  if (characterCount(input.message) > KUDO_MESSAGE_MAX_LENGTH) {
    return err(new ValidationError(`Message must be at most ${KUDO_MESSAGE_MAX_LENGTH} characters`, 'message'))
  }
  if (!isKudoCategory(input.category)) return err(new ValidationError('Choose one of the five categories', 'category'))
  return ok({ points: input.points, message: input.message, category: input.category })
}
