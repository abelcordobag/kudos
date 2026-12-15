import type { Caller } from '../../shared/identity'

export type AllowanceAction = 'read' | 'set'

/** What a caller may do with the allowance. Implementations grant by listing roles; anything not listed is denied. */
export interface AllowancePolicy {
  can(caller: Caller, action: AllowanceAction): boolean
}
