import type { RecapAction, RecapPolicy } from '@/lib/core/recap/ports/RecapPolicy'
import { type Caller, Role } from '@/lib/core/shared/identity'

/**
 * Who may do what with the recap. Every action lists its roles; a role or
 * action not listed is denied. Regenerating costs an LLM call and replaces the
 * summary everyone sees, so it is for admins only (work order decision).
 */
const ALLOWED: Readonly<Record<RecapAction, readonly Role[]>> = {
  view: [Role.Admin, Role.Member],
  generate: [Role.Admin, Role.Member],
  regenerate: [Role.Admin],
}

export class RoleRecapPolicy implements RecapPolicy {
  can(caller: Caller, action: RecapAction): boolean {
    return ALLOWED[action]?.includes(caller.role) ?? false
  }
}
