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
  it('produces 12 users (at least one admin), 30 kudos and 8 rewards', () => {
    const { db, result } = seedAt('2026-12-14T15:30:00Z')

    expect(result).toEqual({ ok: true, value: { users: 12, kudos: 30, rewards: 8 } })
    expect(counts(db)).toEqual({ users: 12, kudos: 30, rewards: 8 })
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

  it('dates every kudo within the current month of the company time zone and not after now', () => {
    const { db, now } = seedAt('2026-12-14T15:30:00Z')
    const rows = db.select().from(kudos).all()

    for (const k of rows) {
      expect(monthKey(k.createdAt, NY)).toBe('2026-12')
      expect(k.createdAt.getTime()).toBeLessThanOrEqual(now.getTime())
    }
    // Spread over the month so far, not bunched on one day.
    expect(new Set(rows.map((k) => dayKey(k.createdAt, NY))).size).toBeGreaterThan(7)
  })

  it('keeps every kudo in the new month on day 1 just after local midnight', () => {
    const { db, now } = seedAt('2026-12-01T05:30:00Z') // 00:30 on Dec 1 in New York
    const rows = db.select().from(kudos).all()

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

    expect(rows.every((k) => monthKey(k.createdAt, NY) === '2026-11')).toBe(true)
    expect(rows.some((k) => monthKey(k.createdAt, 'UTC') === '2026-11')).toBe(true)
  })

  it('refuses to run on a database that has data, and inserts nothing', () => {
    const { db } = seedAt('2026-12-14T15:30:00Z')

    const second = seedDemoData(db, { now: new Date('2026-12-14T16:00:00Z'), timeZone: NY, newId })

    expect(second.ok === false && second.error._tag).toBe('Conflict')
    expect(second.ok === false && second.error.message).toBe(NOT_EMPTY_MESSAGE)
    expect(counts(db)).toEqual({ users: 12, kudos: 30, rewards: 8 })
  })

  it('returns an Infrastructure error instead of throwing when the schema is missing', () => {
    const connection = openSqlite(':memory:')
    open.push(connection)

    const result = seedDemoData(connection.db, { now: new Date('2026-12-14T15:30:00Z'), timeZone: NY, newId })

    expect(result.ok === false && result.error._tag).toBe('Infrastructure')
  })
})
