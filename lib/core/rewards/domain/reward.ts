import type { RewardId } from '../../shared/ids'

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
