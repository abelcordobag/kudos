import { type Caller, Role } from '@/lib/core/shared/identity'
import type { UserAction, UserPolicy } from '@/lib/core/user/ports/UserPolicy'

/** Who may do what in the user context. Listed roles only; anything else is denied. */
const ALLOWED: Readonly<Record<UserAction, readonly Role[]>> = {
  accessAdmin: [Role.Admin],
}

export class RoleUserPolicy implements UserPolicy {
  can(caller: Caller, action: UserAction): boolean {
    return ALLOWED[action]?.includes(caller.role) ?? false
  }
}
