import { count, eq } from 'drizzle-orm'
import type { SQLiteTable } from 'drizzle-orm/sqlite-core'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { RunDemoResetIfDue } from '@/lib/core/demo/use-cases/RunDemoResetIfDue'
import { AuditAction } from '@/lib/core/shared/audit'
import { FixedClock } from '@/lib/core/shared/testing/FixedClock'
import { testUserId } from '@/lib/core/shared/testing/identity'
import type { SqliteConnection } from '@/lib/infra/shared/db/connection'
import { appSettings, auditLog, demoState, kudos, reactions, recapAttempts, recaps, rewards, users } from '@/lib/infra/shared/db/schema'
import { seedDemoData } from '@/lib/infra/shared/db/seed'
import { inMemoryDatabase } from '@/lib/infra/shared/db/testing/inMemoryDatabase'
import { DrizzleAuditLog } from '@/lib/infra/shared/DrizzleAuditLog'
import { DEMO_SEED_VERSION } from '@/lib/infra/shared/db/demoData'
import { DrizzleDemoDataStore } from './DrizzleDemoDataStore'

const NY = 'America/New_York'
const seededAt = new Date('2026-12-14T15:00:00Z')
const resetAt = new Date('2026-12-14T21:00:00Z')
let sequence = 0
const newId = () => `id-${++sequence}`

describe('DrizzleDemoDataStore', () => {
  let connection: SqliteConnection
  let store: DrizzleDemoDataStore
  const rows = (table: SQLiteTable) => connection.db.select({ n: count() }).from(table).get()?.n ?? 0

  beforeEach(() => {
    connection = inMemoryDatabase()
    seedDemoData(connection.db, { now: seededAt, timeZone: NY, newId })
    store = new DrizzleDemoDataStore(() => connection.db, NY, newId)
  })
  afterEach(() => connection.close())

  const vandalize = () => {
    const ava = connection.db.select().from(users).where(eq(users.name, 'Ava Thompson')).get()!
    const mateo = connection.db.select().from(users).where(eq(users.name, 'Mateo Garcia')).get()!
    connection.db.insert(kudos).values({ id: 'k-rude', senderId: mateo.id, receiverId: ava.id, points: 50, message: 'something rude', category: 'made_work_fun', createdAt: seededAt }).run()
    connection.db.insert(reactions).values({ id: 'r-1', kudoId: 'k-rude', userId: ava.id, reaction: 'clap', createdAt: seededAt }).run()
    connection.db.update(rewards).set({ active: false, deletedAt: seededAt }).run()
    connection.db.update(appSettings).set({ monthlyAllowance: 0 }).run()
    connection.db.update(users).set({ role: 'admin' }).where(eq(users.id, mateo.id)).run()
    return mateo.id
  }

  it('restores kudos, rewards, allowance and users to the seed in one transaction', async () => {
    const mateo = vandalize()

    const restored = await store.restoreSeed(resetAt)

    expect(restored).toEqual({ ok: true, value: { users: 12, kudos: 54, rewards: 8 } })
    expect([rows(users), rows(kudos), rows(rewards), rows(reactions)]).toEqual([12, 54, 8, 0])
    expect(connection.db.select().from(kudos).where(eq(kudos.message, 'something rude')).all()).toEqual([])
    expect(connection.db.select().from(rewards).all().every((r) => r.active && r.deletedAt === null)).toBe(true)
    expect(connection.db.select().from(appSettings).get()?.monthlyAllowance).toBe(100)
    expect(connection.db.select().from(users).where(eq(users.id, mateo)).get()?.role).toBe('member')
    expect(await store.state()).toEqual({ ok: true, value: { lastResetAt: resetAt, seedVersion: DEMO_SEED_VERSION } })
  })

  it('keeps the same user ids, so a session from before the reset still finds its user', async () => {
    const before = connection.db.select({ id: users.id }).from(users).all().map((u) => u.id).sort()

    await store.restoreSeed(resetAt)

    expect(connection.db.select({ id: users.id }).from(users).all().map((u) => u.id).sort()).toEqual(before)
  })

  it('keeps the cached recap and its writer cooldown, written by a user the reset re-creates', async () => {
    const ava = connection.db.select().from(users).where(eq(users.name, 'Ava Thompson')).get()!
    connection.db.insert(recaps).values({ id: 'rc-1', month: '2026-12', summary: '{"highlights":["Kept"],"quotes":[]}', generatedAt: seededAt, generatedBy: ava.id }).run()
    connection.db.insert(recapAttempts).values({ month: '2026-12', attemptedAt: seededAt }).run()
    const before = [connection.db.select().from(recaps).all(), connection.db.select().from(recapAttempts).all()]

    const restored = await store.restoreSeed(resetAt)

    expect(restored.ok).toBe(true)
    expect([connection.db.select().from(recaps).all(), connection.db.select().from(recapAttempts).all()]).toEqual(before)
  })

  it('leaves the audit trail untouched', async () => {
    const audit = new DrizzleAuditLog(() => connection.db, async () => '203.0.113.7', { AUDIT_IP_SALT: 'salt-salt-salt-salt' })
    await audit.record({ actorId: testUserId('u-x'), action: AuditAction.GiveKudo, targetId: 'k-rude', outcome: 'ok', at: seededAt })
    const trail = connection.db.select().from(auditLog).all()

    await store.restoreSeed(resetAt)

    expect(connection.db.select().from(auditLog).all()).toEqual(trail)
  })

  it('changes nothing when the restore fails half way (one transaction)', async () => {
    vandalize()
    const broken = new DrizzleDemoDataStore(() => connection.db, NY, () => 'same-id') // duplicate kudo ids fail the insert

    const result = await broken.restoreSeed(resetAt)

    expect(result.ok === false && result.error._tag).toBe('Infrastructure')
    expect(connection.db.select().from(kudos).where(eq(kudos.message, 'something rude')).all()).toHaveLength(1)
    expect(connection.db.select().from(demoState).all()).toEqual([])
  })

  it('end to end: the reset use-case with a fake Clock restores after the interval and the audit survives', async () => {
    const clock = new FixedClock(seededAt)
    const audit = new DrizzleAuditLog(() => connection.db, async () => null, {})
    const tick = () => new RunDemoResetIfDue(store, { resetIntervalHours: 6 }, audit, clock).execute()
    vandalize()

    const first = await tick()
    clock.set(resetAt)
    const second = await tick()

    expect(first.ok && first.value.kind).toBe('baseline')
    expect(second.ok && second.value.kind).toBe('reset')
    expect(rows(kudos)).toBe(54)
    expect(connection.db.select().from(auditLog).all().map((a) => a.action)).toEqual(['demo.reset'])
  })

  it('end to end: after a deploy that changes the seed, the first tick restores it at once and stores the new version', async () => {
    const clock = new FixedClock(seededAt)
    const audit = new DrizzleAuditLog(() => connection.db, async () => null, {})
    const previousDeploy = new DrizzleDemoDataStore(() => connection.db, NY, newId, DEMO_SEED_VERSION - 1)
    await previousDeploy.markBaseline(seededAt)
    const mateo = vandalize()

    clock.set(new Date(seededAt.getTime() + 60 * 60 * 1000)) // boot an hour later, well before the 6 h
    const boot = await new RunDemoResetIfDue(store, { resetIntervalHours: 6 }, audit, clock).execute()
    const nextTick = await new RunDemoResetIfDue(store, { resetIntervalHours: 6 }, audit, clock).execute()

    expect(boot.ok && boot.value.kind === 'reset' && boot.value.reason).toBe('seedChanged')
    expect(nextTick.ok && nextTick.value.kind).toBe('notDue')
    expect(connection.db.select().from(users).where(eq(users.id, mateo)).get()?.role).toBe('member')
    expect(connection.db.select().from(demoState).get()?.seedVersion).toBe(DEMO_SEED_VERSION)
  })

  it('reads a demo state stored before seed versions existed as version null', async () => {
    connection.db.insert(demoState).values({ id: 1, lastResetAt: seededAt }).run()

    expect(await store.state()).toEqual({ ok: true, value: { lastResetAt: seededAt, seedVersion: null } })
  })
})
