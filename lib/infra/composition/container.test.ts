import { afterEach, describe, expect, it, vi } from 'vitest'
import { EnvAppConfig } from '../shared/EnvAppConfig'
import { SystemClock } from '../shared/SystemClock'
import { makeContainer } from './container'

afterEach(() => vi.unstubAllEnvs())

describe('makeContainer', () => {
  it('wires the SystemClock and EnvAppConfig adapters', () => {
    vi.stubEnv('APP_TIMEZONE', 'Europe/Madrid')

    const container = makeContainer()

    expect(container.clock).toBeInstanceOf(SystemClock)
    expect(container.config).toBeInstanceOf(EnvAppConfig)
    expect(container.config.timeZone).toBe('Europe/Madrid')
  })

  it('refuses to recreate the database in production', () => {
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('DATABASE_PATH', ':memory:')

    const result = makeContainer().maintenance.recreate()

    expect(result.ok === false && result.error._tag).toBe('Conflict')
  })

  it('migrates, seeds and lists users through the use-case on an in-memory database', async () => {
    vi.stubEnv('DATABASE_PATH', ':memory:')
    const container = makeContainer()

    expect(container.maintenance.migrate().ok).toBe(true)
    expect(container.maintenance.seedDemoData()).toEqual({ ok: true, value: { users: 12, kudos: 30, rewards: 8 } })
    const listed = await container.listActiveUsers.execute()

    expect(listed.ok && listed.value).toHaveLength(12)
    expect(listed.ok && Object.keys(listed.value[0] ?? {}).sort()).toEqual(['avatarUrl', 'id', 'name'])
  })

  it('returns an error, not a crash, when DATABASE_PATH is missing', () => {
    vi.stubEnv('DATABASE_PATH', '')

    const result = makeContainer().maintenance.seedDemoData()

    expect(result.ok === false && result.error._tag).toBe('Infrastructure')
  })
})
