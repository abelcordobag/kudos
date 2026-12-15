import type { InfrastructureError } from '../../shared/errors'
import { ok, type Result } from '../../shared/result'
import type { UserDirectoryEntry } from '../domain/user'
import type { UserRepository } from '../ports/UserRepository'

/**
 * The people picker of the demo login: active users, by name, with only the
 * public fields. It runs before anyone is identified, so it has no policy and
 * must never return email, role or any other private field.
 */
export class ListActiveUsers {
  constructor(private readonly users: UserRepository) {}

  async execute(): Promise<Result<readonly UserDirectoryEntry[], InfrastructureError>> {
    const users = await this.users.listActive()
    if (!users.ok) return users

    const entries = users.value
      .map(({ id, name, avatarUrl }): UserDirectoryEntry => ({ id, name, avatarUrl }))
      .sort((a, b) => a.name.localeCompare(b.name, 'en'))

    return ok(entries)
  }
}
