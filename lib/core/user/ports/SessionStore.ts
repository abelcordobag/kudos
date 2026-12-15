import type { InfrastructureError } from '../../shared/errors'
import type { UserId } from '../../shared/ids'
import type { Result } from '../../shared/result'

/**
 * Starts and ends the session of the person using the app. Whoever implements
 * it also implements the IdentityProvider that reads the session back (today
 * the demo login; later SSO), so swapping it is a change in makeContainer() only.
 */
export interface SessionStore {
  start(userId: UserId): Promise<Result<void, InfrastructureError>>
  end(): Promise<Result<void, InfrastructureError>>
}
