import type { Caller } from '../../shared/identity'

/**
 * What a caller may do with points and redemptions. Implementations grant by
 * listing roles; anything not listed is denied.
 *
 * - readOwnPoints: see one's own received, reserved, spent and available points
 * - requestRedemption: ask for a reward, reserving its cost
 * - listOwnRedemptions: see one's own requests
 * - listPendingRedemptions: see everyone's pending requests
 * - decideRedemption: approve or reject a pending request
 */
export type RedemptionAction = 'readOwnPoints' | 'requestRedemption' | 'listOwnRedemptions' | 'listPendingRedemptions' | 'decideRedemption'

export interface RedemptionPolicy {
  can(caller: Caller, action: RedemptionAction): boolean
}
