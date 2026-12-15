import { Role } from '@/lib/core/shared/identity'
import type { KudosDatabase } from '../connection'
import { users } from '../schema'

const created = new Date('2026-01-01T00:00:00Z')

/** Inserts active users with the given ids (members unless listed in `admins`). For tests only. */
export const insertUsers = (db: KudosDatabase, ids: readonly string[], admins: readonly string[] = []): void => {
  db.insert(users)
    .values(
      ids.map((id) => ({
        id,
        name: `Person ${id}`,
        email: `${id}@example.com`,
        role: admins.includes(id) ? Role.Admin : Role.Member,
        createdAt: created,
      })),
    )
    .run()
}
