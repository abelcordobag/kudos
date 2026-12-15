import type { RedemptionAction, RedemptionPolicy } from '@/lib/core/redemption/ports/RedemptionPolicy'
import { type Caller, Role } from '@/lib/core/shared/identity'

/** Who may do what with points and redemptions. Every action lists its roles; a role or action not listed is denied. */
const ALLOWED: Readonly<Record<RedemptionAction, readonly Role[]>> = {
  readOwnPoints: [Role.Admin, Role.Member],
  requestRedemption: [Role.Admin, Role.Member],
  listOwnRedemptions: [Role.Admin, Role.Member],
  listPendingRedemptions: [Role.Admin],
  decideRedemption: [Role.Admin],
}

export class RoleRedemptionPolicy implements RedemptionPolicy {
  can(caller: Caller, action: RedemptionAction): boolean {
    return ALLOWED[action]?.includes(caller.role) ?? false
  }
}
