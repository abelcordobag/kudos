import type { Caller } from '../../shared/identity'

/** What a caller may do in the user context. Granted by listing roles in the adapter. */
export type UserAction = 'accessAdmin'

export interface UserPolicy {
  can(caller: Caller, action: UserAction): boolean
}
