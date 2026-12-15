import { createHash } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { count, sql } from 'drizzle-orm'
import { afterEach, describe, expect, it } from 'vitest'
import {
  KUDO_CATEGORIES,
  KUDO_MESSAGE_MAX_LENGTH,
  KUDO_POINTS_MAX,
  KUDO_POINTS_MIN,
  KUDOS_PER_RECEIVER_PER_DAY_MAX,
} from '@/lib/core/kudos/domain/kudo'
import { DEFAULT_MONTHLY_ALLOWANCE } from '@/lib/core/allowance/domain/allowance'
import { EXAMPLE_REWARD_LABEL, REWARD_TYPES } from '@/lib/core/rewards/domain/reward'
import { dayKey, monthKey, startOfMonth } from '@/lib/core/shared/calendar'
import { Role } from '@/lib/core/shared/identity'
import { FixedClock } from '@/lib/core/shared/testing/FixedClock'
import { applyMigrations, openSqlite, type SqliteConnection } from './connection'
import { appSettings, kudos, rewards, users } from './schema'
import { buildDemoData, DEMO_SEED_VERSION } from './demoData'
import { NOT_EMPTY_MESSAGE, seedDemoData } from './seed'
import { inMemoryDatabase } from './testing/inMemoryDatabase'

const NY = 'America/New_York'
let sequence = 0
const newId = () => `id-${++sequence}`

const open: SqliteConnection[] = []
const freshDatabase = () => {
  const connection = inMemoryDatabase()
  open.push(connection)
  return connection.db
}
afterEach(() => {
  while (open.length) open.pop()?.close()
})

const seedAt = (iso: string) => {
  const db = freshDatabase()
  const clock = new FixedClock(new Date(iso))
  const result = seedDemoData(db, { now: clock.now(), timeZone: NY, newId })
  return { db, result, now: clock.now() }
}

const counts = (db: ReturnType<typeof freshDatabase>) => ({
  users: db.select({ n: count() }).from(users).get()?.n,
  kudos: db.select({ n: count() }).from(kudos).get()?.n,
  rewards: db.select({ n: count() }).from(rewards).get()?.n,
})

describe('migrations', () => {
  it('create every table on an empty SQLite file', () => {
    const dir = mkdtempSync(join(tmpdir(), 'kudos-migrations-'))
    const connection = openSqlite(join(dir, 'kudos.db'))
    try {
      applyMigrations(connection.db)
      const tables = connection.db
        .all<{ name: string }>(
          sql`select name from sqlite_master where type = 'table' and name not in ('__drizzle_migrations', 'sqlite_sequence') order by name`,
        )
        .map((row) => row.name)

      expect(tables).toEqual(['app_settings', 'audit_log', 'demo_state', 'kudos', 'reactions', 'recap_attempts', 'recaps', 'redemptions', 'rewards', 'users'])
    } finally {
      connection.close()
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe('seedDemoData', () => {
  it('produces 12 users (at least one admin), 54 kudos (30 this month) and 8 rewards', () => {
    const { db, result } = seedAt('2026-12-14T15:30:00Z')

    expect(result).toEqual({ ok: true, value: { users: 12, kudos: 54, rewards: 8 } })
    expect(counts(db)).toEqual({ users: 12, kudos: 54, rewards: 8 })
    const people = db.select().from(users).all()
    expect(people.filter((u) => u.role === Role.Admin).length).toBeGreaterThanOrEqual(1)
    expect(people.every((u) => u.avatarUrl === null && u.deletedAt === null)).toBe(true)
    expect(new Set(people.map((u) => u.email)).size).toBe(12)
  })

  it('stores the default monthly allowance setting', () => {
    const { db } = seedAt('2026-12-14T15:30:00Z')

    expect(db.select().from(appSettings).all()).toMatchObject([{ id: 1, monthlyAllowance: DEFAULT_MONTHLY_ALLOWANCE }])
  })

  it('makes every kudo respect the rules of the brief', () => {
    const { db, now } = seedAt('2026-12-14T15:30:00Z')
    const rows = db.select().from(kudos).all()

    const perPairPerDay = new Map<string, number>()
    const perSenderThisMonth = new Map<string, number>()
    for (const k of rows) {
      expect(k.points).toBeGreaterThanOrEqual(KUDO_POINTS_MIN)
      expect(k.points).toBeLessThanOrEqual(KUDO_POINTS_MAX)
      expect(k.message.length).toBeGreaterThan(0)
      expect(k.message.length).toBeLessThanOrEqual(KUDO_MESSAGE_MAX_LENGTH)
      expect(KUDO_CATEGORIES).toContain(k.category)
      expect(k.senderId).not.toBe(k.receiverId)

      const pair = `${k.senderId}>${k.receiverId}@${dayKey(k.createdAt, NY)}`
      perPairPerDay.set(pair, (perPairPerDay.get(pair) ?? 0) + 1)
      if (monthKey(k.createdAt, NY) === monthKey(now, NY)) {
        perSenderThisMonth.set(k.senderId, (perSenderThisMonth.get(k.senderId) ?? 0) + k.points)
      }
    }
    expect(Math.max(...perPairPerDay.values())).toBeLessThanOrEqual(KUDOS_PER_RECEIVER_PER_DAY_MAX)
    expect(Math.max(...perSenderThisMonth.values())).toBeLessThanOrEqual(DEFAULT_MONTHLY_ALLOWANCE)
  })

  it('keeps every sender within the allowance last month too, and never more than 3 kudos to one person a day', () => {
    const { db } = seedAt('2026-12-14T15:30:00Z')
    const rows = db.select().from(kudos).all()

    const perSenderPerMonth = new Map<string, number>()
    const perReceiverPerDay = new Map<string, number>()
    for (const k of rows) {
      const month = `${k.senderId}@${monthKey(k.createdAt, NY)}`
      perSenderPerMonth.set(month, (perSenderPerMonth.get(month) ?? 0) + k.points)
      const day = `${k.receiverId}@${dayKey(k.createdAt, NY)}`
      perReceiverPerDay.set(day, (perReceiverPerDay.get(day) ?? 0) + 1)
    }
    expect(Math.max(...perSenderPerMonth.values())).toBeLessThanOrEqual(DEFAULT_MONTHLY_ALLOWANCE)
    expect(Math.max(...perReceiverPerDay.values())).toBeLessThanOrEqual(KUDOS_PER_RECEIVER_PER_DAY_MAX)
  })

  it('lets one person afford the 500 XP reward and two the 300 XP ones, keeps the rest below, and leaves everyone points to give', () => {
    const { db, now } = seedAt('2026-12-14T15:30:00Z')
    const rows = db.select().from(kudos).all()
    const people = db.select().from(users).all()
    const costs = db.select().from(rewards).all().map((r) => r.cost)

    const received = new Map<string, number>()
    const givenThisMonth = new Map<string, number>()
    for (const k of rows) {
      received.set(k.receiverId, (received.get(k.receiverId) ?? 0) + k.points)
      if (monthKey(k.createdAt, NY) === monthKey(now, NY)) givenThisMonth.set(k.senderId, (givenThisMonth.get(k.senderId) ?? 0) + k.points)
    }
    const xpOf = (name: string) => received.get(people.find((p) => p.name === name)?.id ?? '') ?? 0
    const balances = people.map((p) => received.get(p.id) ?? 0)

    expect(costs).toEqual(expect.arrayContaining([300, 500]))
    expect(xpOf('Amara Okafor')).toBeGreaterThanOrEqual(500)
    expect(balances.filter((xp) => xp >= 300)).toHaveLength(3)
    expect(balances.filter((xp) => xp < 100).length).toBeGreaterThanOrEqual(8)
    for (const p of people) expect(DEFAULT_MONTHLY_ALLOWANCE - (givenThisMonth.get(p.id) ?? 0)).toBeGreaterThanOrEqual(40)
  })

  it('builds the same kudos every time for the same instant', () => {
    const at = { now: new Date('2026-12-14T15:30:00Z'), timeZone: NY, newId: () => 'x' }
    expect(buildDemoData(at)).toEqual(buildDemoData(at))
  })

  it('has a fingerprint tied to DEMO_SEED_VERSION: change the seed, bump the version, then update both here', () => {
    const data = buildDemoData({ now: new Date('2026-12-14T15:30:00Z'), timeZone: NY, newId: () => 'x' })
    const fingerprint = createHash('sha256').update(JSON.stringify(data)).digest('hex').slice(0, 16)

    expect({ version: DEMO_SEED_VERSION, fingerprint }).toEqual({ version: 3, fingerprint: '6ad181d97488d595' })
  })

  it('uses all five categories and more than one points value', () => {
    const { db } = seedAt('2026-12-14T15:30:00Z')
    const rows = db.select().from(kudos).all()

    expect(new Set(rows.map((k) => k.category))).toEqual(new Set(KUDO_CATEGORIES))
    expect(new Set(rows.map((k) => k.points)).size).toBeGreaterThan(3)
  })

  it('labels every reward as an example and covers the four types', () => {
    const { db } = seedAt('2026-12-14T15:30:00Z')
    const rows = db.select().from(rewards).all()

    expect(rows.every((r) => r.label === EXAMPLE_REWARD_LABEL)).toBe(true)
    expect(new Set(rows.map((r) => r.type))).toEqual(new Set(REWARD_TYPES))
  })

  it('dates 30 kudos within the current month and 24 in the previous one (company time zone), none after now', () => {
    const { db, now } = seedAt('2026-12-14T15:30:00Z')
    const rows = db.select().from(kudos).all()

    const thisMonth = rows.filter((k) => monthKey(k.createdAt, NY) === '2026-12')
    const lastMonth = rows.filter((k) => monthKey(k.createdAt, NY) === '2026-11')
    expect([thisMonth.length, lastMonth.length]).toEqual([30, 24])
    for (const k of rows) expect(k.createdAt.getTime()).toBeLessThanOrEqual(now.getTime())
    // Spread over each month, not bunched on one day.
    expect(new Set(thisMonth.map((k) => dayKey(k.createdAt, NY))).size).toBeGreaterThan(7)
    expect(new Set(lastMonth.map((k) => dayKey(k.createdAt, NY))).size).toBeGreaterThan(20)
  })

  it('keeps every kudo in the new month on day 1 just after local midnight', () => {
    const { db, now } = seedAt('2026-12-01T05:30:00Z') // 00:30 on Dec 1 in New York
    const rows = db.select().from(kudos).all().filter((k) => monthKey(k.createdAt, NY) === '2026-12')

    expect(rows).toHaveLength(30)
    for (const k of rows) {
      expect(k.createdAt.getTime()).toBeGreaterThanOrEqual(startOfMonth(now, NY).getTime())
      expect(k.createdAt.getTime()).toBeLessThanOrEqual(now.getTime())
      expect(monthKey(k.createdAt, NY)).toBe('2026-12')
    }
  })

  it('uses the local month when the instant is already next month in UTC', () => {
    const { db } = seedAt('2026-12-01T03:00:00Z') // 22:00 on Nov 30 in New York
    const rows = db.select().from(kudos).all()

    expect(rows.filter((k) => monthKey(k.createdAt, NY) === '2026-11')).toHaveLength(30)
    expect(rows.filter((k) => monthKey(k.createdAt, NY) === '2026-10')).toHaveLength(24)
    expect(rows.some((k) => monthKey(k.createdAt, 'UTC') === '2026-11')).toBe(true)
  })

  it('refuses to run on a database that has data, and inserts nothing', () => {
    const { db } = seedAt('2026-12-14T15:30:00Z')

    const second = seedDemoData(db, { now: new Date('2026-12-14T16:00:00Z'), timeZone: NY, newId })

    expect(second.ok === false && second.error._tag).toBe('Conflict')
    expect(second.ok === false && second.error.message).toBe(NOT_EMPTY_MESSAGE)
    expect(counts(db)).toEqual({ users: 12, kudos: 54, rewards: 8 })
  })

  it('returns an Infrastructure error instead of throwing when the schema is missing', () => {
    const connection = openSqlite(':memory:')
    open.push(connection)

    const result = seedDemoData(connection.db, { now: new Date('2026-12-14T15:30:00Z'), timeZone: NY, newId })

    expect(result.ok === false && result.error._tag).toBe('Infrastructure')
  })
})
