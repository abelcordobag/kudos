import type { Caller } from '../../shared/identity'

export type KudoAction = 'give' | 'list' | 'react'

/** What a caller may do with kudos. Implementations grant by listing roles; anything not listed is denied. */
export interface KudoPolicy {
  can(caller: Caller, action: KudoAction): boolean
}
