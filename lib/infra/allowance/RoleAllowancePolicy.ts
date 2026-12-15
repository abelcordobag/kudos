import type { AllowanceAction, AllowancePolicy } from '@/lib/core/allowance/ports/AllowancePolicy'
import { type Caller, Role } from '@/lib/core/shared/identity'

/** Who may do what with the allowance. Only an admin changes it; a role or action not listed is denied. */
const ALLOWED: Readonly<Record<AllowanceAction, readonly Role[]>> = {
  read: [Role.Admin, Role.Member],
  set: [Role.Admin],
}

export class RoleAllowancePolicy implements AllowancePolicy {
  can(caller: Caller, action: AllowanceAction): boolean {
    return ALLOWED[action]?.includes(caller.role) ?? false
  }
}
