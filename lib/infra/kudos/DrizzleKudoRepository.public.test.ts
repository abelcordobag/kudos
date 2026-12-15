import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { monthOf } from '@/lib/core/shared/calendar'
import type { SqliteConnection } from '@/lib/infra/shared/db/connection'
import { kudos, reactions, users } from '@/lib/infra/shared/db/schema'
import { insertUsers } from '@/lib/infra/shared/db/testing/fixtures'
import { inMemoryDatabase } from '@/lib/infra/shared/db/testing/inMemoryDatabase'
import { DrizzleKudoRepository } from './DrizzleKudoRepository'

const NY = 'America/New_York'
const december = monthOf(new Date('2026-12-14T15:00:00Z'), NY)

describe('DrizzleKudoRepository public reads', () => {
  let connection: SqliteConnection
  let repository: DrizzleKudoRepository
  let sequence = 0

  const insertKudo = (sender: string, receiver: string, points: number, iso: string, over: Partial<typeof kudos.$inferInsert> = {}) => {
    const id = `k-${String(++sequence).padStart(3, '0')}`
    connection.db
      .insert(kudos)
      .values({ id, senderId: sender, receiverId: receiver, points, message: `Thanks ${id}`, category: 'great_teamwork', createdAt: new Date(iso), ...over })
      .run()
    return id
  }
  const react = (kudoId: string, userId: string, reaction: string, deleted = false) =>
    connection.db
      .insert(reactions)
      .values({ id: `${kudoId}-${userId}-${reaction}`, kudoId, userId, reaction, createdAt: new Date('2026-12-14T16:00:00Z'), deletedAt: deleted ? new Date('2026-12-14T17:00:00Z') : null })
      .run()

  beforeEach(() => {
    connection = inMemoryDatabase()
    insertUsers(connection.db, ['u-a', 'u-b', 'u-c', 'u-d'])
    repository = new DrizzleKudoRepository(connection.db)
    sequence = 0
  })
  afterEach(() => connection.close())

  describe('latest', () => {
    it('returns null when there are no kudos', async () => {
      expect(await repository.latest()).toEqual({ ok: true, value: null })
    })

    it('returns the newest active kudo with names and active reaction counts, and no viewer state', async () => {
      insertKudo('u-a', 'u-b', 10, '2026-12-10T15:00:00Z')
      const newest = insertKudo('u-c', 'u-d', 20, '2026-12-14T15:00:00Z', { message: '<script>alert(1)</script>' })
      insertKudo('u-b', 'u-a', 30, '2026-12-15T15:00:00Z', { deletedAt: new Date('2026-12-15T16:00:00Z') })
      react(newest, 'u-a', 'clap')
      react(newest, 'u-b', 'clap')
      react(newest, 'u-a', 'rocket', true)

      const result = await repository.latest()

      expect(result.ok && result.value).toEqual({
        id: newest,
        sender: { id: 'u-c', name: 'Person u-c', avatarUrl: null },
        receiver: { id: 'u-d', name: 'Person u-d', avatarUrl: null },
        points: 20,
        message: '<script>alert(1)</script>',
        category: 'great_teamwork',
        createdAt: new Date('2026-12-14T15:00:00Z'),
        reactions: { clap: 2, heart: 0, rocket: 0 },
      })
    })
  })

  describe('topReceivers', () => {
    it('ranks active receivers by points received inside the month, most first, ties by name', async () => {
      insertKudo('u-a', 'u-b', 20, '2026-12-02T15:00:00Z')
      insertKudo('u-c', 'u-b', 15, '2026-12-03T15:00:00Z')
      insertKudo('u-a', 'u-c', 35, '2026-12-04T15:00:00Z')
      insertKudo('u-b', 'u-d', 35, '2026-12-05T15:00:00Z')
      insertKudo('u-b', 'u-a', 5, '2026-12-06T15:00:00Z')

      const result = await repository.topReceivers(december, 3)

      expect(result.ok && result.value.map((r) => [r.person.id, r.person.name, r.points])).toEqual([
        ['u-b', 'Person u-b', 35],
        ['u-c', 'Person u-c', 35],
        ['u-d', 'Person u-d', 35],
      ])
    })

    it('leaves out kudos outside the month (in the company time zone) and soft-deleted kudos', async () => {
      insertKudo('u-a', 'u-b', 50, '2026-12-01T04:30:00Z') // Nov 30, 23:30 in New York
      insertKudo('u-a', 'u-b', 50, '2027-01-01T05:00:00Z') // Jan 1, 00:00 in New York
      insertKudo('u-a', 'u-c', 50, '2026-12-10T15:00:00Z', { deletedAt: new Date('2026-12-11T15:00:00Z') })
      insertKudo('u-a', 'u-d', 5, '2026-12-01T05:00:00Z') // Dec 1, 00:00 in New York

      const result = await repository.topReceivers(december, 10)

      expect(result.ok && result.value.map((r) => [r.person.id, r.points])).toEqual([['u-d', 5]])
    })

    it('leaves out soft-deleted receivers and people who received nothing', async () => {
      insertKudo('u-a', 'u-b', 40, '2026-12-10T15:00:00Z')
      insertKudo('u-a', 'u-c', 10, '2026-12-10T15:00:00Z')
      connection.db.update(users).set({ deletedAt: new Date('2026-12-12T00:00:00Z') }).where(eq(users.id, 'u-b')).run()

      const result = await repository.topReceivers(december, 10)

      expect(result.ok && result.value.map((r) => r.person.id)).toEqual(['u-c'])
    })

    it('returns at most `limit` rows', async () => {
      insertKudo('u-a', 'u-b', 40, '2026-12-10T15:00:00Z')
      insertKudo('u-a', 'u-c', 30, '2026-12-10T15:00:00Z')
      insertKudo('u-a', 'u-d', 20, '2026-12-10T15:00:00Z')

      const result = await repository.topReceivers(december, 2)

      expect(result.ok && result.value.map((r) => r.person.id)).toEqual(['u-b', 'u-c'])
    })
  })
})
