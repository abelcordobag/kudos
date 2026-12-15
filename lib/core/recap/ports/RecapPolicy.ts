import type { Caller } from '../../shared/identity'

/**
 * view: see a month's recap. generate: write the first summary of a month
 * when someone opens it. regenerate: replace a cached summary.
 */
export type RecapAction = 'view' | 'generate' | 'regenerate'

/** What a caller may do with recaps. Implementations grant by listing roles; anything not listed is denied. */
export interface RecapPolicy {
  can(caller: Caller, action: RecapAction): boolean
}
