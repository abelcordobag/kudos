import type { Caller } from '../../shared/identity'

/**
 * What a caller may do with the reward catalog. Reading the catalog is public
 * (ListRewardCatalog); every change is an action here. Implementations grant
 * by listing roles; anything not listed is denied.
 */
export type RewardAction = 'manageRewards'

export interface RewardPolicy {
  can(caller: Caller, action: RewardAction): boolean
}
