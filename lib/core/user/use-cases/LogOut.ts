import type { InfrastructureError } from '../../shared/errors'
import type { Result } from '../../shared/result'
import type { SessionStore } from '../ports/SessionStore'

/** Ends the current session. Ending a session that does not exist is not an error. */
export class LogOut {
  constructor(private readonly session: SessionStore) {}

  async execute(): Promise<Result<void, InfrastructureError>> {
    return this.session.end()
  }
}
