// Pure helpers for the reward shop. They only word and arrange what the
// server returned: whether a request is accepted is decided by the
// RequestRedemption use-case, which checks the balance and the stock again.
import type { RewardDto } from '@/app/_server/welcome'
import type { RewardType } from '@/lib/core/rewards/domain/reward'
import type { ActionError, UiMessage } from '../wall/messages'

/** Chip labels, in the design's order. */
export const SHOP_FILTERS: readonly { readonly type: RewardType; readonly label: string }[] = [
  { type: 'day_off', label: 'Days off' },
  { type: 'merch', label: 'Merch' },
  { type: 'gift_card', label: 'Gift cards' },
  { type: 'cash', label: 'Cash' },
]

export const shopHref = (type: RewardType | undefined): string => (type === undefined ? '/rewards' : `/rewards?type=${type}`)

export const rewardsOfType = (rewards: readonly RewardDto[], type: RewardType | undefined): readonly RewardDto[] =>
  type === undefined ? rewards : rewards.filter((reward) => reward.type === type)

/**
 * What a card offers. Usability only: it mirrors the server's checks so the
 * button is not offered when it would surely fail.
 */
export type CardState =
  | { readonly kind: 'redeem' }
  | { readonly kind: 'outOfStock' }
  | { readonly kind: 'needMore'; readonly missing: number }
  | { readonly kind: 'unknownBalance' }

export function cardState(reward: Pick<RewardDto, 'cost' | 'stock'>, available: number | null): CardState {
  if (reward.stock !== null && reward.stock <= 0) return { kind: 'outOfStock' }
  if (available === null) return { kind: 'unknownBalance' }
  if (reward.cost > available) return { kind: 'needMore', missing: reward.cost - available }
  return { kind: 'redeem' }
}

export const stockText = (stock: number | null): string => (stock === null ? 'Unlimited' : stock <= 0 ? 'Out of stock' : `${stock} left`)

/** "XP left after" in the confirmation: what stays available once the cost is on hold. */
export const xpLeftAfter = (available: number, cost: number): number => available - cost

/** Words a refused request for the person. The server decided; this only phrases it. */
export function redeemMessageFor(error: ActionError): UiMessage {
  switch (error.tag) {
    case 'InsufficientBalance':
      // The domain message counts "points"; the balance at the top shows the XP the server holds now.
      return { text: 'Not enough XP for this request: your balance changed. Nothing was put on hold.' }
    case 'Conflict':
      return { text: `${error.message}. Nothing was put on hold.` }
    case 'NotFound':
      return { text: 'That reward is no longer in the catalog. Nothing was put on hold.' }
    case 'Unauthorized':
      return { text: 'Your session has ended.', signIn: true }
    case 'Validation':
      return { text: error.message }
    default:
      return { text: 'Something went wrong. Please try again.' }
  }
}
