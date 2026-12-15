import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { RewardFields } from '@/lib/core/rewards/domain/reward'
import { testRewardId } from '@/lib/core/rewards/testing/InMemoryRewardRepository'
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

  describe('writes', () => {
    const fields: RewardFields = { name: 'Team hoodie', description: 'Warm', cost: 300, type: 'merch', stock: 5, active: true }
    const later = new Date('2026-12-15T00:00:00Z')
    const row = (id: string) => connection.db.select().from(rewards).where(eq(rewards.id, id)).get()

    it('lists every reward that is not deleted, active or not, with its active flag', async () => {
      insert('r-1', { name: 'Mug', cost: 50 })
      insert('r-2', { name: 'Retired', cost: 60, active: false })
      insert('r-3', { name: 'Gone', deletedAt: at })

      const result = await new DrizzleRewardRepository(connection.db).listAll()

      expect(result.ok && result.value.map((r) => [r.id, r.active])).toEqual([
        ['r-1', true],
        ['r-2', false],
      ])
    })

    it('creates a reward with the given id, label and both timestamps', async () => {
      const result = await new DrizzleRewardRepository(connection.db, () => 'r-new').create(fields, 'Example label', later)

      expect(result).toEqual({ ok: true, value: { ...fields, id: 'r-new', label: 'Example label' } })
      expect(row('r-new')).toMatchObject({ label: 'Example label' })
      expect(row('r-new')).toMatchObject({ createdAt: later, updatedAt: later, deletedAt: null })
    })

    it('updates the editable fields and keeps the label and creation time', async () => {
      insert('r-1', { label: 'Example – values set by the company' })

      const result = await new DrizzleRewardRepository(connection.db).update(testRewardId('r-1'), fields, later)

      expect(result).toEqual({ ok: true, value: { ...fields, id: 'r-1', label: 'Example – values set by the company' } })
      expect(row('r-1')).toMatchObject({ createdAt: at, updatedAt: later })
    })

    it('sets the active flag', async () => {
      insert('r-1')
      const result = await new DrizzleRewardRepository(connection.db).setActive(testRewardId('r-1'), false, later)
      expect(result.ok && result.value.active).toBe(false)
      expect(row('r-1')?.active).toBe(false)
    })

    it('soft-deletes: the row stays with deleted_at set, and a second delete or an update is NotFound', async () => {
      insert('r-1')
      const repository = new DrizzleRewardRepository(connection.db)

      expect(await repository.softDelete(testRewardId('r-1'), later)).toEqual({ ok: true, value: undefined })

      expect(row('r-1')).toMatchObject({ deletedAt: later, name: 'Reward r-1' })
      expect(await repository.softDelete(testRewardId('r-1'), later)).toMatchObject({ ok: false, error: { _tag: 'NotFound' } })
      expect(await repository.update(testRewardId('r-1'), fields, later)).toMatchObject({ ok: false, error: { _tag: 'NotFound' } })
      expect(await repository.setActive(testRewardId('r-1'), true, later)).toMatchObject({ ok: false, error: { _tag: 'NotFound' } })
    })

    it('is NotFound for a reward that does not exist', async () => {
      expect(await new DrizzleRewardRepository(connection.db).update(testRewardId('r-x'), fields, later)).toMatchObject({
        ok: false,
        error: { _tag: 'NotFound', message: 'That reward does not exist' },
      })
    })

    it('returns Infrastructure instead of throwing when a write fails', async () => {
      const repository = new DrizzleRewardRepository(connection.db)
      connection.close()
      expect(await repository.create(fields, null, later)).toMatchObject({ ok: false, error: { _tag: 'Infrastructure' } })
    })
  })
})
