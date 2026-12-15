import { and, asc, eq, isNull } from 'drizzle-orm'
import { InfrastructureError, NotFoundError } from '@/lib/core/shared/errors'
import { Role } from '@/lib/core/shared/identity'
import { UserId } from '@/lib/core/shared/ids'
import { err, ok, type Result } from '@/lib/core/shared/result'
import type { User } from '@/lib/core/user/domain/user'
import type { UserRepository } from '@/lib/core/user/ports/UserRepository'
import type { KudosDatabase } from '@/lib/infra/shared/db/connection'
import { users } from '@/lib/infra/shared/db/schema'

type UserRow = typeof users.$inferSelect

const ROLES: readonly string[] = Object.values(Role)

/** Maps a row to the domain type. The id is branded through the shared constructor. */
const toUser = (row: UserRow): Result<User, InfrastructureError> => {
  const id = UserId(row.id)
  if (!id.ok) return err(new InfrastructureError('A user row has no id'))
  if (!ROLES.includes(row.role)) return err(new InfrastructureError(`User ${row.id} has an unknown role`))
  return ok({ id: id.value, name: row.name, email: row.email, role: row.role, avatarUrl: row.avatarUrl })
}

const failure = (action: string, cause: unknown) => err(new InfrastructureError(`Could not ${action}`, cause))

export class DrizzleUserRepository implements UserRepository {
  constructor(private readonly db: KudosDatabase) {}

  async listActive(): Promise<Result<readonly User[], InfrastructureError>> {
    try {
      const rows = this.db.select().from(users).where(isNull(users.deletedAt)).orderBy(asc(users.name)).all()
      const list: User[] = []
      for (const row of rows) {
        const user = toUser(row)
        if (!user.ok) return user
        list.push(user.value)
      }
      return ok(list)
    } catch (cause) {
      return failure('list users', cause)
    }
  }

  async findById(id: UserId): Promise<Result<User, NotFoundError | InfrastructureError>> {
    try {
      const row = this.db
        .select()
        .from(users)
        .where(and(eq(users.id, id), isNull(users.deletedAt)))
        .get()
      if (!row) return err(new NotFoundError('User not found'))
      return toUser(row)
    } catch (cause) {
      return failure('find the user', cause)
    }
  }
}
