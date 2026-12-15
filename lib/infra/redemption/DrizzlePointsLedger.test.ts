import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { testUserId } from '@/lib/core/shared/testing/identity'
import type { SqliteConnection } from '@/lib/infra/shared/db/connection'
import { kudos, redemptions, rewards } from '@/lib/infra/shared/db/schema'
import { insertUsers } from '@/lib/infra/shared/db/testing/fixtures'
import { inMemoryDatabase } from '@/lib/infra/shared/db/testing/inMemoryDatabase'
import { DrizzlePointsLedger } from './DrizzlePointsLedger'

const at = new Date('2026-12-10T15:00:00Z')

describe('DrizzlePointsLedger', () => {
  let connection: SqliteConnection
  let sequence = 0

  const kudo = (sender: string, receiver: string, points: number, deletedAt: Date | null = null, createdAt = at) =>
    connection.db
      .insert(kudos)
      .values({ id: `k-${++sequence}`, senderId: sender, receiverId: receiver, points, message: 'Thanks', category: 'great_teamwork', createdAt, deletedAt })
      .run()
  const redemption = (userId: string, points: number, status: 'pending' | 'approved' | 'rejected') =>
    connection.db
      .insert(redemptions)
      .values({
        id: `x-${++sequence}`,
        userId,
        rewardId: 'r-1',
        points,
        status,
        requestedAt: at,
        ...(status !== 'pending' && { decidedAt: at, decidedBy: 'u-admin' }),
      })
      .run()

  beforeEach(() => {
    connection = inMemoryDatabase()
    insertUsers(connection.db, ['u-a', 'u-b', 'u-admin'], ['u-admin'])
    connection.db.insert(rewards).values({ id: 'r-1', name: 'Hoodie', description: 'Warm', cost: 30, type: 'merch', createdAt: at, updatedAt: at }).run()
    sequence = 0
  })
  afterEach(() => connection.close())

  it('sums received (all time, active kudos only), reserved (pending) and spent (approved); rejected counts nowhere', async () => {
    kudo('u-b', 'u-a', 40)
    kudo('u-b', 'u-a', 25, null, new Date('2025-03-01T15:00:00Z'))
    kudo('u-b', 'u-a', 50, new Date('2026-12-11T00:00:00Z'))
    kudo('u-a', 'u-b', 10)
    redemption('u-a', 20, 'pending')
    redemption('u-a', 15, 'approved')
    redemption('u-a', 30, 'rejected')
    redemption('u-b', 5, 'approved')

    const result = await new DrizzlePointsLedger(connection.db).totalsFor(testUserId('u-a'))

    expect(result).toEqual({ ok: true, value: { received: 65, reserved: 20, spent: 15 } })
  })

  it('is all zeros for someone with no kudos or redemptions', async () => {
    expect(await new DrizzlePointsLedger(connection.db).totalsFor(testUserId('u-b'))).toEqual({ ok: true, value: { received: 0, reserved: 0, spent: 0 } })
  })

  it('returns Infrastructure instead of throwing when the database fails', async () => {
    const ledger = new DrizzlePointsLedger(connection.db)
    connection.close()

    const result = await ledger.totalsFor(testUserId('u-a'))

    expect(result.ok ? null : result.error._tag).toBe('Infrastructure')
  })
})
