import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuditAction } from '@/lib/core/shared/audit'
import { testUserId } from '@/lib/core/shared/testing/identity'
import type { SqliteConnection } from './db/connection'
import { auditLog } from './db/schema'
import { inMemoryDatabase } from './db/testing/inMemoryDatabase'
import { DrizzleAuditLog, hashIp } from './DrizzleAuditLog'
import { clientIpFromForwardedFor } from './NextClientIp'

const IP = '203.0.113.77'
const SALT = 'test-salt-test-salt-test-salt-123'
const at = new Date('2026-12-14T15:00:00Z')
const entry = { actorId: testUserId('u-ana'), action: AuditAction.GiveKudo, targetId: 'k-1', outcome: 'ok', at }

describe('DrizzleAuditLog', () => {
  let connection: SqliteConnection
  beforeEach(() => (connection = inMemoryDatabase()))
  afterEach(() => {
    connection.close()
    vi.restoreAllMocks()
  })

  const log = (env: Record<string, string> = { AUDIT_IP_SALT: SALT }) => new DrizzleAuditLog(() => connection.db, async () => IP, env, () => 'a-1')

  it('stores actor, action, target, outcome, time and the salted IP hash', async () => {
    await log().record(entry)

    expect(connection.db.select().from(auditLog).all()).toEqual([
      { id: 'a-1', at, actorId: 'u-ana', action: 'kudo.give', targetId: 'k-1', outcome: 'ok', ipHash: hashIp(IP, SALT) },
    ])
  })

  it('never stores the raw IP anywhere in the database', async () => {
    await log().record(entry)

    const everything = connection.sqlite
      .prepare("select name from sqlite_master where type = 'table'")
      .all()
      .map((t) => JSON.stringify(connection.sqlite.prepare(`select * from "${(t as { name: string }).name}"`).all()))
      .join('\n')
    expect(everything).not.toContain(IP)
  })

  it('gives the same hash for the same client and a different one for another client or salt', () => {
    expect(hashIp(IP, SALT)).toBe(hashIp(IP, SALT))
    expect(hashIp('203.0.113.78', SALT)).not.toBe(hashIp(IP, SALT))
    expect(hashIp(IP, `${SALT}x`)).not.toBe(hashIp(IP, SALT))
  })

  it('stores a null hash without AUDIT_IP_SALT and does not even read the IP', async () => {
    let read = false
    await new DrizzleAuditLog(() => connection.db, async () => ((read = true), IP), {}, () => 'a-1').record(entry)

    expect(connection.db.select().from(auditLog).get()?.ipHash).toBeNull()
    expect(read).toBe(false)
  })

  it('does not throw when the write fails, and logs neither the IP nor the salt', async () => {
    const logged: string[] = []
    vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => void logged.push(args.join(' ')))
    connection.close()

    await expect(log().record(entry)).resolves.toBeUndefined()

    expect(logged).toEqual(['audit: could not record kudo.give: TypeError'])
    expect(logged.join()).not.toContain(IP)
    expect(logged.join()).not.toContain(SALT)
    connection = inMemoryDatabase()
  })

  it('rejects an action outside the list (CHECK) without throwing', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)

    await log().record({ ...entry, action: 'kudo.delete' as never })

    expect(connection.db.select().from(auditLog).all()).toHaveLength(0)
  })
})

describe('clientIpFromForwardedFor', () => {
  it('takes the last value, the one the proxy appended', () => {
    expect(clientIpFromForwardedFor('1.1.1.1, 10.0.0.1, 203.0.113.77')).toBe('203.0.113.77')
    expect(clientIpFromForwardedFor(' 203.0.113.77 ')).toBe('203.0.113.77')
    expect(clientIpFromForwardedFor(null)).toBeNull()
    expect(clientIpFromForwardedFor('')).toBeNull()
  })
})
