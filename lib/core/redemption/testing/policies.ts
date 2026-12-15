import type { RewardAction, RewardPolicy } from '../../rewards/ports/RewardPolicy'
import type { RedemptionAction, RedemptionPolicy } from '../ports/RedemptionPolicy'

/** Fake RedemptionPolicy that grants exactly the listed actions to anyone, so a test proves which action a use-case asks for. */
export const grantsRedemption = (...actions: RedemptionAction[]): RedemptionPolicy => ({ can: (_caller, action) => actions.includes(action) })

/** Fake RewardPolicy that grants exactly the listed actions to anyone. */
export const grantsReward = (...actions: RewardAction[]): RewardPolicy => ({ can: (_caller, action) => actions.includes(action) })
