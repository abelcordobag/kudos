import { AuditAction, type AuditLog, outcomeOf } from '../../shared/audit'
import type { Clock } from '../../shared/clock'
import type { InfrastructureError } from '../../shared/errors'
import type { IdentityProvider } from '../../shared/identity'
import type { Result } from '../../shared/result'
import type { SessionStore } from '../ports/SessionStore'

/**
 * Ends the current session. It never fails because the session is already
 * invalid (expired, tampered, deleted user): the session is cleared anyway
 * and the logout is audited with no actor.
 */
export class LogOut {
  constructor(
    private readonly identity: IdentityProvider,
    private readonly session: SessionStore,
    private readonly audit: AuditLog,
    private readonly clock: Clock,
  ) {}

  async execute(): Promise<Result<void, InfrastructureError>> {
    const caller = await this.identity.current()
    const actorId = caller.ok ? caller.value.id : null
    const ended = await this.session.end()
    await this.audit.record({ actorId, action: AuditAction.LogOut, targetId: actorId, outcome: outcomeOf(ended), at: this.clock.now() })
    return ended
  }
}
