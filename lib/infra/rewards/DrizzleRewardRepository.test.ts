import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { SqliteConnection } from '@/lib/infra/shared/db/connection'
import { rewards } from '@/lib/infra/shared/db/schema'
import { inMemoryDatabase } from '@/lib/infra/shared/db/testing/inMemoryDatabase'
import { DrizzleRewardRepository } from './DrizzleRewardRepository'

const at = new Date('2026-12-01T00:00:00Z')

describe('DrizzleRewardRepository', () => {
  let connection: SqliteConnection

  const insert = (id: string, over: Partial<typeof rewards.$inferInsert> = {}) =>
    connection.db
      .insert(rewards)
      .values({ id, name: `Reward ${id}`, description: 'A reward', cost: 100, type: 'merch', createdAt: at, updatedAt: at, ...over })
      .run()

  beforeEach(() => {
    connection = inMemoryDatabase()
  })
  afterEach(() => connection.close())

  it('lists active rewards that are not deleted, cheapest first then by name, with every catalog field', async () => {
    insert('r-1', { name: 'Team hoodie', cost: 300, stock: 10, label: 'Example – values set by the company' })
    insert('r-2', { name: 'Coffee card', cost: 100, type: 'gift_card' })
    insert('r-3', { name: 'Bookstore card', cost: 100, type: 'gift_card' })
    insert('r-4', { name: 'Retired mug', active: false })
    insert('r-5', { name: 'Deleted day off', type: 'day_off', deletedAt: at })

    const result = await new DrizzleRewardRepository(connection.db).listActive()

    expect(result.ok && result.value).toEqual([
      { id: 'r-3', name: 'Bookstore card', description: 'A reward', cost: 100, type: 'gift_card', stock: null, label: null },
      { id: 'r-2', name: 'Coffee card', description: 'A reward', cost: 100, type: 'gift_card', stock: null, label: null },
      { id: 'r-1', name: 'Team hoodie', description: 'A reward', cost: 300, type: 'merch', stock: 10, label: 'Example – values set by the company' },
    ])
  })

  it('returns an empty catalog when there are no rewards', async () => {
    expect(await new DrizzleRewardRepository(connection.db).listActive()).toEqual({ ok: true, value: [] })
  })

  it('returns Infrastructure instead of throwing when the database fails', async () => {
    const repository = new DrizzleRewardRepository(connection.db)
    connection.close()

    const result = await repository.listActive()

    expect(result.ok ? null : result.error._tag).toBe('Infrastructure')
  })
})
