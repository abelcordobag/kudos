import type { KudoAction, KudoPolicy } from '@/lib/core/kudos/ports/KudoPolicy'
import { type Caller, Role } from '@/lib/core/shared/identity'

/** Who may do what with kudos. Every action lists its roles; a role or action not listed is denied. */
const ALLOWED: Readonly<Record<KudoAction, readonly Role[]>> = {
  give: [Role.Admin, Role.Member],
  list: [Role.Admin, Role.Member],
  react: [Role.Admin, Role.Member],
}

export class RoleKudoPolicy implements KudoPolicy {
  can(caller: Caller, action: KudoAction): boolean {
    return ALLOWED[action]?.includes(caller.role) ?? false
  }
}
