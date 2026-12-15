import { ValidationError } from '../../shared/errors'
import type { RewardId } from '../../shared/ids'
import { err, ok, type Result } from '../../shared/result'

export const RewardType = {
  Merch: 'merch',
  DayOff: 'day_off',
  GiftCard: 'gift_card',
  Cash: 'cash',
} as const
export type RewardType = (typeof RewardType)[keyof typeof RewardType]
export const REWARD_TYPES: readonly RewardType[] = Object.values(RewardType)

export const REWARD_TYPE_LABELS: Readonly<Record<RewardType, string>> = {
  merch: 'Merch',
  day_off: 'Day off',
  gift_card: 'Gift card',
  cash: 'Cash',
}

/**
 * Days off and cash are decisions of HR and leadership, not of this app: every
 * seeded reward carries this label so the catalog never reads as a promise.
 */
export const EXAMPLE_REWARD_LABEL = 'Example – values set by the company'

/** A reward as the catalog shows it to anyone. */
export interface CatalogReward {
  readonly id: RewardId
  readonly name: string
  readonly description: string
  /** Points it costs. */
  readonly cost: number
  readonly type: RewardType
  /** Units left; null means unlimited. */
  readonly stock: number | null
  /** E.g. EXAMPLE_REWARD_LABEL; null when the company set none. */
  readonly label: string | null
}

export const isRewardType = (value: string): value is RewardType => (REWARD_TYPES as readonly string[]).includes(value)

/** A reward as an admin manages it: the catalog fields plus whether it is offered. */
export interface Reward extends CatalogReward {
  readonly active: boolean
}

export const REWARD_NAME_MAX_LENGTH = 80
export const REWARD_DESCRIPTION_MAX_LENGTH = 280
export const REWARD_COST_MAX = 100_000
export const REWARD_STOCK_MAX = 100_000

/**
 * The only fields an admin can set on a reward. Anything else in the input
 * (id, label, timestamps, deleted marker…) is never copied into a write.
 */
export interface RewardFields {
  readonly name: string
  readonly description: string
  readonly cost: number
  readonly type: RewardType
  readonly stock: number | null
  readonly active: boolean
}

export interface RewardFieldsInput {
  readonly name: string
  readonly description: string
  readonly cost: number
  readonly type: string
  readonly stock: number | null
  readonly active: boolean
}

const characterCount = (text: string): number => [...text].length

/** Validates and whitelists the reward fields. Name and description are trimmed. */
export const validateRewardFields = (input: RewardFieldsInput): Result<RewardFields, ValidationError> => {
  const name = input.name.trim()
  if (name.length === 0) return err(new ValidationError('Name is required', 'name'))
  if (characterCount(name) > REWARD_NAME_MAX_LENGTH) {
    return err(new ValidationError(`Name must be at most ${REWARD_NAME_MAX_LENGTH} characters`, 'name'))
  }
  const description = input.description.trim()
  if (characterCount(description) > REWARD_DESCRIPTION_MAX_LENGTH) {
    return err(new ValidationError(`Description must be at most ${REWARD_DESCRIPTION_MAX_LENGTH} characters`, 'description'))
  }
  if (!Number.isInteger(input.cost) || input.cost < 1 || input.cost > REWARD_COST_MAX) {
    return err(new ValidationError(`Cost must be a whole number from 1 to ${REWARD_COST_MAX}`, 'cost'))
  }
  if (!isRewardType(input.type)) return err(new ValidationError('Choose merch, day off, gift card or cash', 'type'))
  if (input.stock !== null && (!Number.isInteger(input.stock) || input.stock < 0 || input.stock > REWARD_STOCK_MAX)) {
    return err(new ValidationError(`Stock must be empty (unlimited) or a whole number from 0 to ${REWARD_STOCK_MAX}`, 'stock'))
  }
  return ok({ name, description, cost: input.cost, type: input.type, stock: input.stock, active: input.active })
}
