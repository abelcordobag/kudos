import { InfrastructureError } from '../../shared/errors'
import { Role } from '../../shared/identity'
import type { UserId } from '../../shared/ids'
import { err, ok } from '../../shared/result'
import type { SessionStore } from '../ports/SessionStore'
import type { UserPolicy } from '../ports/UserPolicy'

/** Fake UserPolicy: admin access for the Admin role only, like the real table. */
export const adminsOnly: UserPolicy = { can: (caller) => caller.role === Role.Admin }

/** Fake SessionStore that records what happened to the session. */
export class InMemorySessionStore implements SessionStore {
  current: UserId | null = null
  failing = false

  async start(userId: UserId) {
    if (this.failing) return err(new InfrastructureError('session store down'))
    this.current = userId
    return ok(undefined)
  }

  async end() {
    if (this.failing) return err(new InfrastructureError('session store down'))
    this.current = null
    return ok(undefined)
  }
}
