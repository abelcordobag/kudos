import { isRewardType, type RewardType } from '@/lib/core/rewards/domain/reward'

/** The shop's ?type= filter: a known reward type, or no filter. */
export const shopType = (raw: string | string[] | undefined): RewardType | undefined => (typeof raw === 'string' && isRewardType(raw) ? raw : undefined)
