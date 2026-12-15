import { afterEach, describe, expect, it, vi } from 'vitest'
import { testUserId } from '@/lib/core/shared/testing/identity'
import { testRewardId } from '@/lib/core/rewards/testing/InMemoryRewardRepository'
import { RedemptionId } from '@/lib/core/shared/ids'
import { EnvAppConfig } from '../shared/EnvAppConfig'
import { SystemClock } from '../shared/SystemClock'
import { makeContainer } from './container'

const testRedemptionId = (raw: string) => {
  const id = RedemptionId(raw)
  if (!id.ok) throw new Error('bad id')
  return id.value
}

afterEach(() => vi.unstubAllEnvs())

describe('makeContainer', () => {
  it('wires the SystemClock and EnvAppConfig adapters', () => {
    vi.stubEnv('APP_TIMEZONE', 'Europe/Madrid')

    const container = makeContainer()

    expect(container.clock).toBeInstanceOf(SystemClock)
    expect(container.config).toBeInstanceOf(EnvAppConfig)
    expect(container.config.timeZone).toBe('Europe/Madrid')
  })

  it('refuses to recreate the database in production', async () => {
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('DATABASE_PATH', ':memory:')

    const result = await makeContainer().maintenance.recreate()

    expect(result.ok === false && result.error._tag).toBe('Conflict')
  })

  it('migrates, seeds and lists users through the use-case on an in-memory database', async () => {
    vi.stubEnv('DATABASE_PATH', ':memory:')
    const container = makeContainer()

    expect(container.maintenance.migrate().ok).toBe(true)
    expect(container.maintenance.seedDemoData()).toEqual({ ok: true, value: { users: 12, kudos: 30, rewards: 8 } })
    const listed = await container.listActiveUsers.execute()

    expect(listed.ok && listed.value).toHaveLength(12)
    expect(listed.ok && Object.keys(listed.value[0] ?? {}).sort()).toEqual(['canAdminister', 'id', 'name'])
    expect(listed.ok && listed.value.filter((p) => p.canAdminister).map((p) => p.name)).toEqual(['Ava Thompson'])

    // The welcome page's public reads answer from the seed with no caller.
    const [rules, latest, top, catalog] = await Promise.all([
      container.getGameRules.execute(),
      container.getLatestKudo.execute(),
      container.listTopReceivers.execute({ limit: 3 }),
      container.listRewardCatalog.execute(),
    ])
    expect(rules.ok && rules.value.monthlyAllowance).toBe(100)
    expect(latest.ok && latest.value !== null).toBe(true)
    expect(top.ok && top.value).toHaveLength(3)
    expect(catalog.ok && catalog.value).toHaveLength(8)
  })

  it('returns an error, not a crash, when DATABASE_PATH is missing', () => {
    vi.stubEnv('DATABASE_PATH', '')

    const result = makeContainer().maintenance.seedDemoData()

    expect(result.ok === false && result.error._tag).toBe('Infrastructure')
  })

  it('resolves identity from the request: outside a request every use-case that needs a caller fails without crashing', async () => {
    vi.stubEnv('DATABASE_PATH', ':memory:')
    vi.stubEnv('SESSION_SECRET', 'x'.repeat(32))
    const container = makeContainer()
    container.maintenance.migrate()

    const results = await Promise.all([
      container.getCurrentUser.execute(),
      container.canAccessAdmin.execute(),
      container.giveKudo.execute({ receiverId: testUserId('u-anyone'), points: 10, message: 'hi', category: 'great_teamwork' }),
      container.listKudos.execute(),
      container.setMonthlyAllowance.execute({ monthlyAllowance: 120 }),
      container.getMyPoints.execute(),
      container.requestRedemption.execute({ rewardId: testRewardId('r-any') }),
      container.listMyRedemptions.execute(),
      container.listPendingRedemptions.execute(),
      container.approveRedemption.execute({ redemptionId: testRedemptionId('red-any') }),
      container.rejectRedemption.execute({ redemptionId: testRedemptionId('red-any') }),
      container.listAllRewards.execute(),
      container.createReward.execute({ name: 'x', description: '', cost: 1, type: 'merch', stock: null, active: true }),
      container.updateReward.execute({ rewardId: testRewardId('r-any'), fields: { name: 'x', description: '', cost: 1, type: 'merch', stock: null, active: true } }),
      container.deactivateReward.execute({ rewardId: testRewardId('r-any') }),
      container.deleteReward.execute({ rewardId: testRewardId('r-any') }),
    ])

    // next/headers has no request here, so the cookie cannot be read: nobody is identified.
    expect(results.map((r) => r.ok)).toEqual(Array(16).fill(false))
  })

  it('identifies nobody when SESSION_SECRET is missing (fails closed)', async () => {
    vi.stubEnv('DATABASE_PATH', ':memory:')
    vi.stubEnv('SESSION_SECRET', '')
    const container = makeContainer()
    container.maintenance.migrate()

    const result = await container.getCurrentUser.execute()

    expect(result.ok === false && result.error._tag).toBe('Unauthorized')
  })

  it('restores the demo data on an open database without deleting the file (db:reset)', async () => {
    vi.stubEnv('DATABASE_PATH', ':memory:')
    const container = makeContainer()
    container.maintenance.migrate()

    const restored = await container.maintenance.recreate()
    const listed = await container.listActiveUsers.execute()

    expect(restored).toEqual({ ok: true, value: { users: 12, kudos: 30, rewards: 8 } })
    expect(listed.ok && listed.value).toHaveLength(12)
  })

  it('answers the health check from the database', async () => {
    vi.stubEnv('DATABASE_PATH', ':memory:')
    expect((await makeContainer().checkHealth.execute()).ok).toBe(true)

    vi.stubEnv('DATABASE_PATH', '')
    const down = await makeContainer().checkHealth.execute()
    expect(down.ok === false && down.error._tag).toBe('Infrastructure')
  })

  it('keeps the demo reset disabled when DEMO_RESET_INTERVAL_HOURS is unset', async () => {
    vi.stubEnv('DATABASE_PATH', ':memory:')
    vi.stubEnv('DEMO_RESET_INTERVAL_HOURS', '')

    expect(await makeContainer().maintenance.runDemoResetIfDue.execute()).toEqual({ ok: true, value: { kind: 'disabled' } })
  })

})
