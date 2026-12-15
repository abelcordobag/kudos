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
