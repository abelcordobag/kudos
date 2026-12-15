import type { InfrastructureError } from '../../shared/errors'
import { ok, type Result } from '../../shared/result'
import type { PlayerEntry } from '../domain/user'
import type { UserPolicy } from '../ports/UserPolicy'
import type { UserRepository } from '../ports/UserRepository'

/**
 * The player select of the demo login: active users, by name, with only the
 * public fields. It runs before anyone is identified, so no caller is checked.
 * It must never return email, role or any other private field: whether a
 * person may administer is a flag the UserPolicy computes, not the role.
 */
export class ListActiveUsers {
  constructor(
    private readonly users: UserRepository,
    private readonly policy: UserPolicy,
  ) {}

  async execute(): Promise<Result<readonly PlayerEntry[], InfrastructureError>> {
    const users = await this.users.listActive()
    if (!users.ok) return users

    const entries = users.value
      .map(({ id, name, role }): PlayerEntry => ({
        id,
        name,
        canAdminister: this.policy.can({ id, role }, 'accessAdmin'),
      }))
      .sort((a, b) => a.name.localeCompare(b.name, 'en'))

    return ok(entries)
  }
}
