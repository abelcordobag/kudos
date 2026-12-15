import { NotFoundError } from '../../shared/errors'
import { Role } from '../../shared/identity'
import type { UserId } from '../../shared/ids'
import { err, ok } from '../../shared/result'
import type { User } from '../domain/user'
import type { UserRepository } from '../ports/UserRepository'

/** Fake UserRepository. `deleted` ids behave as soft-deleted. */
export class InMemoryUserRepository implements UserRepository {
  private readonly users = new Map<string, User>()
  private readonly deleted = new Set<string>()

  add(id: UserId, name = `Person ${id}`, role: User['role'] = Role.Member): this {
    this.users.set(id, { id, name, email: `${id}@example.com`, role, avatarUrl: null })
    return this
  }

  softDelete(id: UserId): this {
    this.deleted.add(id)
    return this
  }

  async listActive() {
    return ok([...this.users.values()].filter((u) => !this.deleted.has(u.id)))
  }

  async findById(id: UserId) {
    const user = this.users.get(id)
    return user && !this.deleted.has(id) ? ok(user) : err(new NotFoundError('User not found'))
  }
}
