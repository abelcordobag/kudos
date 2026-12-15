import { type InfrastructureError, UnauthorizedError } from '../../shared/errors'
import type { IdentityProvider } from '../../shared/identity'
import { err, ok, type Result } from '../../shared/result'
import type { UserPolicy } from '../ports/UserPolicy'

/** Gate of the Admin screen: Unauthorized unless the UserPolicy grants admin access. */
export class CanAccessAdmin {
  constructor(
    private readonly identity: IdentityProvider,
    private readonly policy: UserPolicy,
  ) {}

  async execute(): Promise<Result<void, UnauthorizedError | InfrastructureError>> {
    const caller = await this.identity.current()
    if (!caller.ok) return caller
    if (!this.policy.can(caller.value, 'accessAdmin')) return err(new UnauthorizedError('Not authorized'))
    return ok(undefined)
  }
}
