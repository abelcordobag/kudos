import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Role } from '@/lib/core/shared/identity'
import { UserId } from '@/lib/core/shared/ids'
import type { SqliteConnection } from '@/lib/infra/shared/db/connection'
import { users } from '@/lib/infra/shared/db/schema'
import { inMemoryDatabase } from '@/lib/infra/shared/db/testing/inMemoryDatabase'
import { DrizzleUserRepository } from './DrizzleUserRepository'

const created = new Date('2026-12-01T12:00:00Z')

const userId = (raw: string): UserId => {
  const r = UserId(raw)
  if (!r.ok) throw new Error('bad test id')
  return r.value
}

describe('DrizzleUserRepository', () => {
  let connection: SqliteConnection
  let repository: DrizzleUserRepository

  beforeEach(() => {
    connection = inMemoryDatabase()
    connection.db
      .insert(users)
      .values([
        { id: 'u-1', name: 'Ava Thompson', email: 'ava@example.com', role: Role.Admin, avatarUrl: null, createdAt: created },
        { id: 'u-2', name: 'Liam Carter', email: 'liam@example.com', role: Role.Member, avatarUrl: 'https://img.example.com/l.png', createdAt: created },
        { id: 'u-3', name: 'Gone Person', email: 'gone@example.com', role: Role.Member, avatarUrl: null, createdAt: created, deletedAt: created },
      ])
      .run()
    repository = new DrizzleUserRepository(connection.db)
  })

  afterEach(() => connection.close())

  it('lists active users with their data and branded ids from the rows', async () => {
    const result = await repository.listActive()

    expect(result).toEqual({
      ok: true,
      value: [
        { id: 'u-1', name: 'Ava Thompson', email: 'ava@example.com', role: Role.Admin, avatarUrl: null },
        { id: 'u-2', name: 'Liam Carter', email: 'liam@example.com', role: Role.Member, avatarUrl: 'https://img.example.com/l.png' },
      ],
    })
  })

  it('finds an active user by id', async () => {
    const result = await repository.findById(userId('u-2'))

    expect(result.ok && result.value.name).toBe('Liam Carter')
  })

  it('does not list a soft-deleted user, and the row still exists', async () => {
    const result = await repository.listActive()

    expect(result.ok && result.value.map((u) => u.id)).not.toContain('u-3')
    expect(connection.db.select().from(users).where(eq(users.id, 'u-3')).get()?.deletedAt).toEqual(created)
  })

  it('returns NotFound for a soft-deleted user, and the row still exists', async () => {
    const result = await repository.findById(userId('u-3'))

    expect(result.ok === false && result.error._tag).toBe('NotFound')
    expect(connection.db.select().from(users).where(eq(users.id, 'u-3')).get()).toBeDefined()
  })

  it('returns NotFound for an unknown id', async () => {
    const result = await repository.findById(userId('nobody'))

    expect(result.ok === false && result.error._tag).toBe('NotFound')
  })

  it('stops listing a user once it is soft-deleted', async () => {
    connection.db.update(users).set({ deletedAt: created }).where(eq(users.id, 'u-2')).run()

    const list = await repository.listActive()
    const found = await repository.findById(userId('u-2'))

    expect(list.ok && list.value.map((u) => u.id)).toEqual(['u-1'])
    expect(found.ok === false && found.error._tag).toBe('NotFound')
    expect(connection.db.select().from(users).all()).toHaveLength(3)
  })

  it('returns an Infrastructure error instead of throwing when the database fails', async () => {
    connection.close()

    const list = await repository.listActive()
    const found = await repository.findById(userId('u-1'))

    expect(list.ok === false && list.error._tag).toBe('Infrastructure')
    expect(found.ok === false && found.error._tag).toBe('Infrastructure')
    connection = inMemoryDatabase()
  })
})
