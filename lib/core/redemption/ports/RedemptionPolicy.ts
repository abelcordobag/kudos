import type { Caller } from '../../shared/identity'

/**
 * What a caller may do with points and redemptions. Implementations grant by
 * listing roles; anything not listed is denied. The redemption work order
 * adds its actions (request, approve, reject) here.
 */
export type RedemptionAction = 'readOwnPoints'

export interface RedemptionPolicy {
  can(caller: Caller, action: RedemptionAction): boolean
}
