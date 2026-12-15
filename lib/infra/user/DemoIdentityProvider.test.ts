import { createHmac } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Role } from '@/lib/core/shared/identity'
import { FixedClock } from '@/lib/core/shared/testing/FixedClock'
import { testUserId } from '@/lib/core/shared/testing/identity'
import type { SqliteConnection } from '@/lib/infra/shared/db/connection'
import { users } from '@/lib/infra/shared/db/schema'
import { insertUsers } from '@/lib/infra/shared/db/testing/fixtures'
import { inMemoryDatabase } from '@/lib/infra/shared/db/testing/inMemoryDatabase'
import { InMemoryCookieJar } from '@/lib/infra/shared/testing/InMemoryCookieJar'
import { DrizzleUserRepository } from './DrizzleUserRepository'
import { DemoIdentityProvider, SESSION_COOKIE, SESSION_TTL_SECONDS } from './DemoIdentityProvider'

const SECRET = 'test-secret-that-is-at-least-32-characters-long'
const ana = testUserId('u-ana')
const boss = testUserId('u-boss')
const start = new Date('2026-12-14T15:00:00Z')

describe('DemoIdentityProvider', () => {
  let connection: SqliteConnection
  let jar: InMemoryCookieJar
  let clock: FixedClock

  beforeEach(() => {
    connection = inMemoryDatabase()
    insertUsers(connection.db, [ana, boss], [boss])
    jar = new InMemoryCookieJar()
    clock = new FixedClock(start)
  })
  afterEach(() => connection.close())

  const provider = (env: Record<string, string | undefined> = { SESSION_SECRET: SECRET }) =>
    new DemoIdentityProvider(jar, new DrizzleUserRepository(connection.db), clock, env)
  const token = () => jar.cookies.get(SESSION_COOKIE)?.value ?? ''
  const tag = async (p = provider()) => {
    const result = await p.current()
    return result.ok ? result.value : result.error._tag
  }

  it('starts a session and identifies the user with the role read from the database', async () => {
    expect((await provider().start(ana)).ok).toBe(true)

    expect(await tag()).toEqual({ id: ana, role: Role.Member })
  })

  it('reads the role on every request, never from the cookie', async () => {
    await provider().start(ana)
    connection.db.update(users).set({ role: 'admin' }).where(eq(users.id, ana)).run()

    expect(await tag()).toEqual({ id: ana, role: Role.Admin })
  })

  it('writes an httpOnly, sameSite lax cookie for 7 days with the id, the expiry from the Clock and a signature', async () => {
    await provider().start(ana)

    const cookie = jar.cookies.get(SESSION_COOKIE)
    expect(cookie?.options).toEqual({ httpOnly: true, sameSite: 'lax', secure: false, path: '/', maxAge: SESSION_TTL_SECONDS })
    const [id, expiry, signature] = token().split('.')
    expect(Buffer.from(id ?? '', 'base64url').toString()).toBe('u-ana')
    expect(Number(expiry)).toBe(start.getTime() + SESSION_TTL_SECONDS * 1000)
    expect(signature).toMatch(/^[\w-]{43}$/)
  })

  it('marks the cookie secure in production', async () => {
    await provider({ SESSION_SECRET: SECRET, NODE_ENV: 'production' }).start(ana)

    expect(jar.cookies.get(SESSION_COOKIE)?.options?.secure).toBe(true)
  })

  it('accepts the session until it expires and rejects it from the expiry instant on', async () => {
    await provider().start(ana)

    clock.set(new Date(start.getTime() + SESSION_TTL_SECONDS * 1000 - 1))
    expect(await tag()).toEqual({ id: ana, role: Role.Member })
    clock.set(new Date(start.getTime() + SESSION_TTL_SECONDS * 1000))
    expect(await tag()).toBe('Unauthorized')
  })

  it('returns Unauthorized without a cookie', async () => {
    expect(await tag()).toBe('Unauthorized')
  })

  it.each([
    ['garbage', 'not-a-token'],
    ['too many parts', 'a.b.c.d'],
    ['a non-numeric expiry', `${Buffer.from('u-ana').toString('base64url')}.soon.sig`],
    ['an empty id', `.${start.getTime() + 1000}.sig`],
  ])('returns Unauthorized for a malformed cookie (%s)', async (_label, value) => {
    jar.put(SESSION_COOKIE, value)

    expect(await tag()).toBe('Unauthorized')
  })

  it('returns Unauthorized when the id is swapped for another user', async () => {
    await provider().start(ana)
    const [, expiry, signature] = token().split('.')
    jar.put(SESSION_COOKIE, `${Buffer.from('u-boss').toString('base64url')}.${expiry}.${signature}`)

    expect(await tag()).toBe('Unauthorized')
  })

  it('returns Unauthorized when the expiry is extended', async () => {
    await provider().start(ana)
    const [id, expiry, signature] = token().split('.')
    jar.put(SESSION_COOKIE, `${id}.${Number(expiry) + 1}.${signature}`)

    expect(await tag()).toBe('Unauthorized')
  })

  it('returns Unauthorized for another spelling of the right signature (non-canonical base64url)', async () => {
    await provider().start(ana)
    const [id, expiry, signature = ''] = token().split('.')
    // The last of 43 characters carries 4 bits; flipping the 2 unused ones decodes to the same bytes.
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
    const last = alphabet.indexOf(signature.at(-1) ?? 'A')
    const twin = `${signature.slice(0, -1)}${alphabet[last ^ 1]}`
    expect(Buffer.from(twin, 'base64url').equals(Buffer.from(signature, 'base64url'))).toBe(true)
    jar.put(SESSION_COOKIE, `${id}.${expiry}.${twin}`)

    expect(await tag()).toBe('Unauthorized')
  })

  it('returns Unauthorized for a cookie signed with another secret', async () => {
    const payload = `${Buffer.from('u-boss').toString('base64url')}.${start.getTime() + 60_000}`
    const forged = createHmac('sha256', 'another-secret-also-32-characters-long!!').update(payload).digest('base64url')
    jar.put(SESSION_COOKIE, `${payload}.${forged}`)

    expect(await tag()).toBe('Unauthorized')
  })

  it('returns Unauthorized for a valid cookie of an unknown or soft-deleted user', async () => {
    const p = provider()
    await p.start(testUserId('u-ghost'))
    expect(await tag(p)).toBe('Unauthorized')

    await p.start(ana)
    connection.db.update(users).set({ deletedAt: start }).where(eq(users.id, ana)).run()
    expect(await tag(p)).toBe('Unauthorized')
  })

  it('ends the session by expiring the cookie', async () => {
    const p = provider()
    await p.start(ana)

    expect((await p.end()).ok).toBe(true)
    expect(jar.cookies.get(SESSION_COOKIE)).toMatchObject({ value: '', options: { maxAge: 0, httpOnly: true } })
    expect(await tag(p)).toBe('Unauthorized')
  })

  it.each([
    ['missing', {}],
    ['shorter than 32 characters', { SESSION_SECRET: 'x'.repeat(31) }],
  ])('fails closed when SESSION_SECRET is %s', async (_label, env: Record<string, string>) => {
    await provider().start(ana) // a cookie that would be valid with the real secret

    const started = await provider(env).start(ana)

    expect(started.ok === false && started.error._tag).toBe('Infrastructure')
    expect(await tag(provider(env))).toBe('Unauthorized')
  })

  it('returns Infrastructure, not a crash, when the cookies cannot be read', async () => {
    const broken = new DemoIdentityProvider(
      { get: async () => Promise.reject(new Error('outside a request')), set: async () => undefined },
      new DrizzleUserRepository(connection.db),
      clock,
      { SESSION_SECRET: SECRET },
    )

    expect(await tag(broken)).toBe('Infrastructure')
  })

  it('returns Infrastructure when the user cannot be read', async () => {
    const p = provider()
    await p.start(ana)
    connection.close()

    expect(await tag(p)).toBe('Infrastructure')
    connection = inMemoryDatabase()
  })
})
