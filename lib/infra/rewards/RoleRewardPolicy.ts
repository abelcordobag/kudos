import type { RewardAction, RewardPolicy } from '@/lib/core/rewards/ports/RewardPolicy'
import { type Caller, Role } from '@/lib/core/shared/identity'

/** Who may change the reward catalog. Every action lists its roles; a role or action not listed is denied. */
const ALLOWED: Readonly<Record<RewardAction, readonly Role[]>> = {
  manageRewards: [Role.Admin],
}

export class RoleRewardPolicy implements RewardPolicy {
  can(caller: Caller, action: RewardAction): boolean {
    return ALLOWED[action]?.includes(caller.role) ?? false
  }
}
