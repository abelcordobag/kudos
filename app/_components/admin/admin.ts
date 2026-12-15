// Pure helpers for the Admin screen. They word and arrange what the server
// returned; every rule (who may decide, valid fields, allowance range) is
// enforced by the use-cases.
import type { ManagedRewardDto } from '@/app/_server/rewards'
import { MONTHLY_ALLOWANCE_MAX, MONTHLY_ALLOWANCE_MIN } from '@/lib/core/allowance/domain/allowance'
import { REWARD_TYPE_LABELS, type RewardType } from '@/lib/core/rewards/domain/reward'
import type { ActionError, UiMessage } from '../wall/messages'

/** Words a refused admin action. The server decided; this only phrases it. */
export function adminMessageFor(error: ActionError): UiMessage {
  switch (error.tag) {
    case 'Validation':
      return { text: error.message, ...(error.field !== undefined && { field: error.field }) }
    case 'Conflict':
      return { text: `${error.message}. The list has been refreshed.` }
    case 'NotFound':
      return { text: 'That is no longer there. The list has been refreshed.' }
    case 'Unauthorized':
      return { text: 'Only an admin can do this, or your session has ended.', signIn: true }
    default:
      return { text: 'Something went wrong. Please try again.' }
  }
}

/** The allowance form's state against the saved value. */
export type AllowanceDraft =
  | { readonly kind: 'unchanged' }
  | { readonly kind: 'invalid'; readonly text: string }
  | { readonly kind: 'changed'; readonly from: number; readonly to: number }

export function allowanceDraft(saved: number, draft: string): AllowanceDraft {
  const trimmed = draft.trim()
  const value = Number(trimmed)
  // Usability only: the use-case checks the same range again.
  if (trimmed === '' || !Number.isInteger(value)) {
    return { kind: 'invalid', text: `Enter a whole number from ${MONTHLY_ALLOWANCE_MIN} to ${MONTHLY_ALLOWANCE_MAX}.` }
  }
  return value === saved ? { kind: 'unchanged' } : { kind: 'changed', from: saved, to: value }
}

/** The reward form as the inputs hold it: numbers are text until sent. */
export interface RewardForm {
  readonly name: string
  readonly description: string
  readonly type: RewardType
  readonly cost: string
  /** Empty means unlimited. */
  readonly stock: string
  readonly active: boolean
}

export const EMPTY_REWARD_FORM: RewardForm = { name: '', description: '', type: 'merch', cost: '', stock: '', active: true }

export const rewardFormOf = (reward: ManagedRewardDto): RewardForm => ({
  name: reward.name,
  description: reward.description,
  type: reward.type,
  cost: String(reward.cost),
  stock: reward.stock === null ? '' : String(reward.stock),
  active: reward.active,
})

/** What the create/update actions receive. Ranges are the server's to check. */
export const rewardInputOf = (form: RewardForm) => ({
  name: form.name,
  description: form.description,
  type: form.type,
  cost: form.cost.trim() === '' ? 0 : Number(form.cost),
  stock: form.stock.trim() === '' ? null : Number(form.stock),
  active: form.active,
})

/** The same reward, shown or hidden: for the update action. */
export const withActive = (reward: ManagedRewardDto, active: boolean) => ({ ...rewardInputOf(rewardFormOf(reward)), active })

export const typeLabel = (type: RewardType): string => REWARD_TYPE_LABELS[type]

export const stockLabel = (stock: number | null): string => (stock === null ? '∞' : String(stock))
