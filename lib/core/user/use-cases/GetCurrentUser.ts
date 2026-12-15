import { type InfrastructureError, UnauthorizedError } from '../../shared/errors'
import type { IdentityProvider } from '../../shared/identity'
import type { UserId } from '../../shared/ids'
import { err, ok, type Result } from '../../shared/result'
import type { UserPolicy } from '../ports/UserPolicy'
import type { UserRepository } from '../ports/UserRepository'

export interface CurrentUser {
  readonly id: UserId
  readonly name: string
  readonly avatarUrl: string | null
  /** Whether the shell shows the Admin link. The admin page checks again on its own. */
  readonly canAccessAdmin: boolean
}

/**
 * "Who am I": the signed-in person's public profile for the app shell. Any
 * identified caller may read their own profile; the role is never returned,
 * only what the UserPolicy allows.
 */
export class GetCurrentUser {
  constructor(
    private readonly identity: IdentityProvider,
    private readonly policy: UserPolicy,
    private readonly users: UserRepository,
  ) {}

  async execute(): Promise<Result<CurrentUser, UnauthorizedError | InfrastructureError>> {
    const caller = await this.identity.current()
    if (!caller.ok) return caller

    const user = await this.users.findById(caller.value.id)
    if (!user.ok) {
      // Deleted between the identity check and this read: treat as signed out.
      const error = user.error
      return err(error._tag === 'NotFound' ? new UnauthorizedError('Sign in to continue') : error)
    }

    const { id, name, avatarUrl } = user.value
    return ok({ id, name, avatarUrl, canAccessAdmin: this.policy.can(caller.value, 'accessAdmin') })
  }
}
