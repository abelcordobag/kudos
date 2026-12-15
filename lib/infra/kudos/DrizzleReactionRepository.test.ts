import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { KudoId } from '@/lib/core/shared/ids'
import { testUserId } from '@/lib/core/shared/testing/identity'
import type { SqliteConnection } from '@/lib/infra/shared/db/connection'
import { kudos, reactions } from '@/lib/infra/shared/db/schema'
import { insertUsers } from '@/lib/infra/shared/db/testing/fixtures'
import { inMemoryDatabase } from '@/lib/infra/shared/db/testing/inMemoryDatabase'
import { DrizzleReactionRepository } from './DrizzleReactionRepository'

const a = testUserId('u-a')
const b = testUserId('u-b')
const kudoId = (raw: string) => {
  const id = KudoId(raw)
  if (!id.ok) throw new Error('bad id')
  return id.value
}
const t1 = new Date('2026-12-14T15:00:00Z')
const t2 = new Date('2026-12-14T16:00:00Z')
const t3 = new Date('2026-12-14T17:00:00Z')

describe('DrizzleReactionRepository', () => {
  let connection: SqliteConnection
  let repository: DrizzleReactionRepository
  let sequence = 0

  beforeEach(() => {
    connection = inMemoryDatabase()
    insertUsers(connection.db, [a, b])
    connection.db
      .insert(kudos)
      .values([
        { id: 'k-1', senderId: a, receiverId: b, points: 10, message: 'm', category: 'great_teamwork', createdAt: t1 },
        { id: 'k-gone', senderId: a, receiverId: b, points: 10, message: 'm', category: 'great_teamwork', createdAt: t1, deletedAt: t1 },
      ])
      .run()
    repository = new DrizzleReactionRepository(connection.db, () => `r-${++sequence}`)
  })
  afterEach(() => connection.close())

  it('adds, removes with a soft delete, and adds again with a new row', async () => {
    const on = await repository.toggle(kudoId('k-1'), b, 'clap', t1)
    const off = await repository.toggle(kudoId('k-1'), b, 'clap', t2)
    const again = await repository.toggle(kudoId('k-1'), b, 'clap', t3)

    expect([on, off, again]).toEqual([
      { ok: true, value: { active: true } },
      { ok: true, value: { active: false } },
      { ok: true, value: { active: true } },
    ])
    const rows = connection.db.select().from(reactions).all()
    expect(rows).toHaveLength(2)
    expect(rows.map((r) => r.deletedAt)).toEqual([t2, null])
  })

  it('keeps reactions independent per user and per emoji', async () => {
    await repository.toggle(kudoId('k-1'), a, 'clap', t1)
    await repository.toggle(kudoId('k-1'), b, 'clap', t1)
    await repository.toggle(kudoId('k-1'), b, 'heart', t1)

    const active = connection.db.select().from(reactions).all().filter((r) => r.deletedAt === null)
    expect(active).toHaveLength(3)
  })

  it('returns NotFound for a missing or soft-deleted kudo and writes nothing', async () => {
    const missing = await repository.toggle(kudoId('k-none'), a, 'clap', t1)
    const deleted = await repository.toggle(kudoId('k-gone'), a, 'clap', t1)

    expect(missing.ok === false && missing.error._tag).toBe('NotFound')
    expect(deleted.ok === false && deleted.error._tag).toBe('NotFound')
    expect(connection.db.select().from(reactions).where(eq(reactions.userId, a)).all()).toHaveLength(0)
  })

  it('returns an Infrastructure error instead of throwing when the database fails', async () => {
    connection.close()

    const result = await repository.toggle(kudoId('k-1'), a, 'clap', t1)

    expect(result.ok === false && result.error._tag).toBe('Infrastructure')
    connection = inMemoryDatabase()
  })
})
