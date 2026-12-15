import { type InfrastructureError, UnauthorizedError } from '../../shared/errors'
import type { IdentityProvider } from '../../shared/identity'
import { err, ok, type Result } from '../../shared/result'
import type { UserDirectoryEntry } from '../../user/domain/user'
import type { UserRepository } from '../../user/ports/UserRepository'
import type { KudoPolicy } from '../ports/KudoPolicy'

/**
 * Who the caller can give a kudo to: active people other than the caller, by
 * name, with public fields only. GiveKudo still enforces every rule; this
 * only keeps the picker honest.
 */
export class ListKudoRecipients {
  constructor(
    private readonly identity: IdentityProvider,
    private readonly policy: KudoPolicy,
    private readonly users: UserRepository,
  ) {}

  async execute(): Promise<Result<readonly UserDirectoryEntry[], UnauthorizedError | InfrastructureError>> {
    const caller = await this.identity.current()
    if (!caller.ok) return caller
    if (!this.policy.can(caller.value, 'give')) return err(new UnauthorizedError('Not allowed to give kudos'))

    const users = await this.users.listActive()
    if (!users.ok) return users

    return ok(
      users.value
        .filter((user) => user.id !== caller.value.id)
        .map(({ id, name, avatarUrl }): UserDirectoryEntry => ({ id, name, avatarUrl }))
        .sort((a, b) => a.name.localeCompare(b.name, 'en')),
    )
  }
}
