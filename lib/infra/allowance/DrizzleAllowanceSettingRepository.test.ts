import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { testUserId } from '@/lib/core/shared/testing/identity'
import type { SqliteConnection } from '@/lib/infra/shared/db/connection'
import { appSettings } from '@/lib/infra/shared/db/schema'
import { insertUsers } from '@/lib/infra/shared/db/testing/fixtures'
import { inMemoryDatabase } from '@/lib/infra/shared/db/testing/inMemoryDatabase'
import { DrizzleAllowanceSettingRepository } from './DrizzleAllowanceSettingRepository'

const boss = testUserId('u-boss')
const at = new Date('2026-12-14T15:00:00Z')

describe('DrizzleAllowanceSettingRepository', () => {
  let connection: SqliteConnection
  let repository: DrizzleAllowanceSettingRepository

  beforeEach(() => {
    connection = inMemoryDatabase()
    insertUsers(connection.db, [boss], [boss])
    repository = new DrizzleAllowanceSettingRepository(connection.db)
  })
  afterEach(() => connection.close())

  it('returns the default of 100 when it was never set', async () => {
    expect(await repository.get()).toEqual({ ok: true, value: 100 })
  })

  it('stores the value with who changed it and when, and overwrites the single row', async () => {
    await repository.set(120, boss, at)
    await repository.set(0, boss, at)

    expect(await repository.get()).toEqual({ ok: true, value: 0 })
    expect(connection.db.select().from(appSettings).all()).toEqual([{ id: 1, monthlyAllowance: 0, updatedAt: at, updatedBy: boss }])
  })

  it('accepts the limits 0 and 1000 and the database rejects 1001', async () => {
    expect((await repository.set(1000, boss, at)).ok).toBe(true)
    const tooHigh = await repository.set(1001, boss, at)

    expect(tooHigh.ok === false && tooHigh.error._tag).toBe('Infrastructure')
    expect(await repository.get()).toEqual({ ok: true, value: 1000 })
  })
})
