import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { monthIntervalOf } from '@/lib/core/shared/calendar'
import type { SqliteConnection } from '@/lib/infra/shared/db/connection'
import { kudos, reactions, users } from '@/lib/infra/shared/db/schema'
import { insertUsers } from '@/lib/infra/shared/db/testing/fixtures'
import { inMemoryDatabase } from '@/lib/infra/shared/db/testing/inMemoryDatabase'
import { DrizzleRecapDataSource } from './DrizzleRecapDataSource'

const NY = 'America/New_York'
const DEC = monthIntervalOf(2026, 12, NY)
const deleted = new Date('2026-12-14T00:00:00Z')

describe('DrizzleRecapDataSource', () => {
  let connection: SqliteConnection
  let source: DrizzleRecapDataSource

  const kudo = (id: string, at: string, over: Partial<typeof kudos.$inferInsert> = {}) =>
    connection.db.insert(kudos).values({ id, senderId: 'u-a', receiverId: 'u-b', points: 10, message: `message ${id}`, category: 'great_teamwork', createdAt: new Date(at), ...over }).run()

  beforeEach(() => {
    connection = inMemoryDatabase()
    insertUsers(connection.db, ['u-a', 'u-b', 'u-c', 'u-gone'])
    source = new DrizzleRecapDataSource(connection.db)
  })
  afterEach(() => connection.close())

  it('returns the month’s active kudos oldest first with names, category and points, inside the local month only', async () => {
    kudo('k-2', '2026-12-10T15:00:00Z', { points: 20, category: 'saved_the_day' })
    kudo('k-1', '2026-12-01T05:00:00Z') // Dec 1, 00:00 in New York: inside
    kudo('k-nov', '2026-12-01T04:59:59Z') // Nov 30 in New York: outside
    kudo('k-jan', '2027-01-01T05:00:00Z') // Jan 1 in New York: outside

    const result = await source.kudosIn(DEC)

    expect(result.ok && result.value.map((k) => k.id)).toEqual(['k-1', 'k-2'])
    expect(result.ok && result.value[1]).toEqual({
      id: 'k-2',
      sender: { id: 'u-a', name: 'Person u-a' },
      receiver: { id: 'u-b', name: 'Person u-b' },
      points: 20,
      category: 'saved_the_day',
      message: 'message k-2',
      createdAt: new Date('2026-12-10T15:00:00Z'),
      reactions: 0,
    })
  })

  it('leaves out soft-deleted kudos and kudos of soft-deleted people', async () => {
    kudo('k-ok', '2026-12-02T15:00:00Z')
    kudo('k-deleted', '2026-12-03T15:00:00Z', { deletedAt: deleted })
    kudo('k-from-gone', '2026-12-04T15:00:00Z', { senderId: 'u-gone' })
    kudo('k-to-gone', '2026-12-05T15:00:00Z', { receiverId: 'u-gone' })
    connection.db.update(users).set({ deletedAt: deleted }).where(eq(users.id, 'u-gone')).run()

    const result = await source.kudosIn(DEC)

    expect(result.ok && result.value.map((k) => k.id)).toEqual(['k-ok'])
  })

  it('counts active reactions per kudo', async () => {
    kudo('k-1', '2026-12-02T15:00:00Z')
    kudo('k-2', '2026-12-03T15:00:00Z')
    const at = new Date('2026-12-05T15:00:00Z')
    connection.db
      .insert(reactions)
      .values([
        { id: 'r-1', kudoId: 'k-1', userId: 'u-b', reaction: 'clap', createdAt: at },
        { id: 'r-2', kudoId: 'k-1', userId: 'u-c', reaction: 'heart', createdAt: at },
        { id: 'r-3', kudoId: 'k-1', userId: 'u-a', reaction: 'rocket', createdAt: at, deletedAt: at },
        { id: 'r-4', kudoId: 'k-2', userId: 'u-c', reaction: 'clap', createdAt: at },
      ])
      .run()

    const result = await source.kudosIn(DEC)

    expect(result.ok && result.value.map((k) => [k.id, k.reactions])).toEqual([
      ['k-1', 2],
      ['k-2', 1],
    ])
  })

  it('returns an empty list for a month without kudos, and Infrastructure when the database fails', async () => {
    expect(await source.kudosIn(DEC)).toEqual({ ok: true, value: [] })
    connection.close()
    const failed = await source.kudosIn(DEC)
    expect(failed.ok === false && failed.error._tag).toBe('Infrastructure')
    connection = inMemoryDatabase()
  })
})
