import type { InfrastructureError, NotFoundError } from '../../shared/errors'
import type { UserId } from '../../shared/ids'
import type { Result } from '../../shared/result'
import type { SessionStore } from '../ports/SessionStore'
import type { UserRepository } from '../ports/UserRepository'

export interface LogInInput {
  readonly userId: UserId
}

/**
 * Demo login: start a session as the chosen active person.
 *
 * Documented exception: like ListActiveUsers it has no policy, because it runs
 * before anyone is identified and the demo lets anyone pick any active user.
 * Soft-deleted or unknown users get NotFound and no session.
 */
export class LogIn {
  constructor(
    private readonly users: UserRepository,
    private readonly session: SessionStore,
  ) {}

  async execute(input: LogInInput): Promise<Result<void, NotFoundError | InfrastructureError>> {
    const user = await this.users.findById(input.userId)
    if (!user.ok) return user
    return this.session.start(user.value.id)
  }
}
