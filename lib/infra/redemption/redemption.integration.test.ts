// The redemption rules run inside the adapter's transactions, so they are also
// run end to end: real use-cases, real Drizzle adapters on SQLite, real role
// policies. Only the IdentityProvider, the Clock and the audit log are fakes.
import { randomUUID } from 'node:crypto'
import { rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { RedemptionDecision } from '@/lib/core/redemption/domain/redemption'
import { DecideRedemption } from '@/lib/core/redemption/use-cases/DecideRedemption'
import { GetMyPoints } from '@/lib/core/redemption/use-cases/GetMyPoints'
import { ListMyRedemptions } from '@/lib/core/redemption/use-cases/ListMyRedemptions'
import { ListPendingRedemptions } from '@/lib/core/redemption/use-cases/ListPendingRedemptions'
import { RequestRedemption } from '@/lib/core/redemption/use-cases/RequestRedemption'
import type { RewardFieldsInput } from '@/lib/core/rewards/domain/reward'
import { CreateReward } from '@/lib/core/rewards/use-cases/CreateReward'
import { DeactivateReward } from '@/lib/core/rewards/use-cases/DeactivateReward'
import { DeleteReward } from '@/lib/core/rewards/use-cases/DeleteReward'
import { UpdateReward } from '@/lib/core/rewards/use-cases/UpdateReward'
import type { Caller } from '@/lib/core/shared/identity'
import { RedemptionId, RewardId } from '@/lib/core/shared/ids'
import { FixedClock } from '@/lib/core/shared/testing/FixedClock'
import { InMemoryAuditLog } from '@/lib/core/shared/testing/InMemoryAuditLog'
import { admin, member, signedInAs } from '@/lib/core/shared/testing/identity'
import { applyMigrations, type KudosDatabase, openSqlite, type SqliteConnection } from '@/lib/infra/shared/db/connection'
import { kudos, redemptions, rewards } from '@/lib/infra/shared/db/schema'
import { insertUsers } from '@/lib/infra/shared/db/testing/fixtures'
import { inMemoryDatabase } from '@/lib/infra/shared/db/testing/inMemoryDatabase'
import { DrizzleRewardRepository } from '../rewards/DrizzleRewardRepository'
import { RoleRewardPolicy } from '../rewards/RoleRewardPolicy'
import { DrizzlePointsLedger } from './DrizzlePointsLedger'
import { DrizzleRedemptionRepository } from './DrizzleRedemptionRepository'
import { RoleRedemptionPolicy } from './RoleRedemptionPolicy'

const ana = member('u-ana')
const leo = member('u-leo')
const boss = admin('u-boss')
const at = new Date('2026-12-15T15:00:00Z')
const seededAt = new Date('2026-12-01T00:00:00Z')

const rewardId = (raw: string) => {
  const id = RewardId(raw)
  if (!id.ok) throw new Error('bad id')
  return id.value
}
const redemptionId = (raw: string) => {
  const id = RedemptionId(raw)
  if (!id.ok) throw new Error('bad id')
  return id.value
}

const seed = (db: KudosDatabase) => {
  insertUsers(db, [ana.id, leo.id, boss.id], [boss.id])
  const reward = (id: string, cost: number, over: Partial<typeof rewards.$inferInsert> = {}) =>
    db.insert(rewards).values({ id, name: `Reward ${id}`, description: 'A reward', cost, type: 'merch', createdAt: seededAt, updatedAt: seededAt, ...over }).run()
  reward('r-mug', 80)
  reward('r-hoodie', 300, { stock: 2 })
  reward('r-sticker', 100, { stock: 1 })
  reward('r-retired', 10, { active: false })
  reward('r-gone', 10, { deletedAt: at })
}

/** The person receives `points` (a multiple of 10) as kudos of 10 from the admin: received points come from kudo records. */
const receive = (db: KudosDatabase, userId: string, points: number) => {
  for (let i = 0; i < points / 10; i++) {
    db.insert(kudos).values({ id: `k-${randomUUID()}`, senderId: boss.id, receiverId: userId, points: 10, message: 'Thanks', category: 'great_teamwork', createdAt: at }).run()
  }
}

const wire = (db: KudosDatabase) => {
  const clock = new FixedClock(at)
  const audit = new InMemoryAuditLog()
  const redemptionPolicy = new RoleRedemptionPolicy()
  const rewardPolicy = new RoleRewardPolicy()
  const repository = new DrizzleRedemptionRepository(db)
  const rewardRepository = new DrizzleRewardRepository(db)
  return {
    request: (caller: Caller) => new RequestRedemption(signedInAs(caller), redemptionPolicy, repository, clock, audit),
    decide: (decision: RedemptionDecision, caller: Caller) => new DecideRedemption(decision, signedInAs(caller), redemptionPolicy, repository, clock, audit),
    points: (caller: Caller) => new GetMyPoints(signedInAs(caller), redemptionPolicy, new DrizzlePointsLedger(db)),
    mine: (caller: Caller) => new ListMyRedemptions(signedInAs(caller), redemptionPolicy, repository),
    pending: (caller: Caller) => new ListPendingRedemptions(signedInAs(caller), redemptionPolicy, repository, new DrizzlePointsLedger(db)),
    create: (caller: Caller) => new CreateReward(signedInAs(caller), rewardPolicy, rewardRepository, clock, audit),
    update: (caller: Caller) => new UpdateReward(signedInAs(caller), rewardPolicy, rewardRepository, clock, audit),
    deactivate: (caller: Caller) => new DeactivateReward(signedInAs(caller), rewardPolicy, rewardRepository, clock, audit),
    remove: (caller: Caller) => new DeleteReward(signedInAs(caller), rewardPolicy, rewardRepository, clock, audit),
  }
}

const balance = async (db: KudosDatabase, caller: Caller) => {
  const result = await wire(db).points(caller).execute()
  if (!result.ok) throw new Error('balance failed')
  return result.value
}

const stockOf = (db: KudosDatabase, id: string) => db.select({ stock: rewards.stock }).from(rewards).where(eq(rewards.id, id)).get()?.stock
const requestCount = (db: KudosDatabase) => db.select().from(redemptions).all().length

describe('redemption rules against the Drizzle adapters', () => {
  let connection: SqliteConnection
  let db: KudosDatabase

  beforeEach(() => {
    connection = inMemoryDatabase()
    db = connection.db
    seed(db)
    receive(db, ana.id, 350)
  })
  afterEach(() => connection.close())

  it('a request reserves the cost: reserved up, available down, spent unchanged, a pending row', async () => {
    const result = await wire(db).request(ana).execute({ rewardId: rewardId('r-mug') })

    expect(result.ok && result.value).toMatchObject({ status: 'pending', points: 80, requester: { id: ana.id, name: `Person ${ana.id}` } })
    expect(await balance(db, ana)).toEqual({ received: 350, reserved: 80, spent: 0, available: 270 })
  })

  it('a request that costs more than available is InsufficientBalance and writes nothing', async () => {
    await wire(db).request(ana).execute({ rewardId: rewardId('r-hoodie') })

    const result = await wire(db).request(ana).execute({ rewardId: rewardId('r-mug') })

    expect(!result.ok && result.error).toMatchObject({ _tag: 'InsufficientBalance', available: 50 })
    expect(requestCount(db)).toBe(1)
    expect(await balance(db, ana)).toEqual({ received: 350, reserved: 300, spent: 0, available: 50 })
  })

  it('approve moves the cost from reserved to spent; reject releases it; both store the note', async () => {
    const { request, decide } = wire(db)
    const first = await request(ana).execute({ rewardId: rewardId('r-mug') })
    const second = await request(ana).execute({ rewardId: rewardId('r-mug') })
    if (!first.ok || !second.ok) throw new Error('setup failed')

    const approved = await decide('approved', boss).execute({ redemptionId: first.value.id, note: 'Enjoy' })
    expect(await balance(db, ana)).toEqual({ received: 350, reserved: 80, spent: 80, available: 190 })
    const rejected = await decide('rejected', boss).execute({ redemptionId: second.value.id, note: 'Out of mugs' })
    expect(await balance(db, ana)).toEqual({ received: 350, reserved: 0, spent: 80, available: 270 })

    expect(approved.ok && [approved.value.status, approved.value.adminNote, approved.value.decidedAt]).toEqual(['approved', 'Enjoy', at])
    expect(rejected.ok && [rejected.value.status, rejected.value.adminNote]).toEqual(['rejected', 'Out of mugs'])
    expect(db.select({ by: redemptions.decidedBy }).from(redemptions).all().map((r) => r.by)).toEqual([boss.id, boss.id])
  })

  it('deciding a request that is no longer pending is a Conflict and changes no balance', async () => {
    const { request, decide } = wire(db)
    const reserved = await request(ana).execute({ rewardId: rewardId('r-hoodie') })
    if (!reserved.ok) throw new Error('setup failed')
    await decide('rejected', boss).execute({ redemptionId: reserved.value.id })
    const before = await balance(db, ana)

    const again = await decide('approved', boss).execute({ redemptionId: reserved.value.id, note: 'changed my mind' })

    expect(!again.ok && again.error._tag).toBe('Conflict')
    expect(await balance(db, ana)).toEqual(before)
    expect(stockOf(db, 'r-hoodie')).toBe(2)
  })

  it('deciding a request that does not exist is NotFound', async () => {
    const result = await wire(db).decide('approved', boss).execute({ redemptionId: redemptionId('red-404') })
    expect(!result.ok && result.error._tag).toBe('NotFound')
  })

  it('a stocked reward loses one unit on request and gets it back on rejection, not on approval', async () => {
    const { request, decide } = wire(db)
    receive(db, ana.id, 1000)
    const a = await request(ana).execute({ rewardId: rewardId('r-hoodie') })
    const b = await request(ana).execute({ rewardId: rewardId('r-hoodie') })
    if (!a.ok || !b.ok) throw new Error('setup failed')
    expect(stockOf(db, 'r-hoodie')).toBe(0)

    const third = await request(ana).execute({ rewardId: rewardId('r-hoodie') })
    expect(!third.ok && third.error._tag).toBe('Conflict')

    await decide('approved', boss).execute({ redemptionId: a.value.id })
    expect(stockOf(db, 'r-hoodie')).toBe(0)
    await decide('rejected', boss).execute({ redemptionId: b.value.id })
    expect(stockOf(db, 'r-hoodie')).toBe(1)
  })

  it('a request and its rejection leave an unlimited reward row untouched', async () => {
    const { request, decide } = wire(db)
    const before = db.select().from(rewards).where(eq(rewards.id, 'r-mug')).get()
    const reserved = await request(ana).execute({ rewardId: rewardId('r-mug') })
    if (!reserved.ok) throw new Error('setup failed')
    await decide('rejected', boss).execute({ redemptionId: reserved.value.id })

    expect(db.select().from(rewards).where(eq(rewards.id, 'r-mug')).get()).toEqual(before)
  })

  it("lists a person's own requests newest first and everyone's pending requests oldest first", async () => {
    receive(db, leo.id, 200)
    const clockAt = (minute: number) => new FixedClock(new Date(Date.UTC(2026, 11, 15, 10, minute)))
    const repository = new DrizzleRedemptionRepository(db)
    const policy = new RoleRedemptionPolicy()
    const requestAt = (caller: Caller, minute: number) =>
      new RequestRedemption(signedInAs(caller), policy, repository, clockAt(minute), new InMemoryAuditLog()).execute({ rewardId: rewardId('r-mug') })
    // Inserted out of time order, so the result order can only come from ORDER BY.
    const first = await requestAt(ana, 1)
    await requestAt(ana, 3)
    await requestAt(leo, 2)
    if (!first.ok) throw new Error('setup failed')
    await wire(db).decide('approved', boss).execute({ redemptionId: first.value.id })

    const mine = await wire(db).mine(ana).execute()
    const pending = await wire(db).pending(boss).execute()

    expect(mine.ok && mine.value.map((r) => [r.requestedAt.getUTCMinutes(), r.status])).toEqual([
      [3, 'pending'],
      [1, 'approved'],
    ])
    expect(pending.ok && pending.value.map(({ request }) => [request.requester.id, request.requestedAt.getUTCMinutes()])).toEqual([
      [leo.id, 2],
      [ana.id, 3],
    ])
    // Each requester's figure is the same available balance the person sees.
    const seen = await Promise.all([wire(db).points(leo).execute(), wire(db).points(ana).execute()])
    expect(pending.ok && pending.value.map((p) => p.requesterAvailable)).toEqual(seen.map((r) => r.ok && r.value.available))
  })

  it('returns Infrastructure instead of throwing when the database fails, for every method', async () => {
    const broken = inMemoryDatabase()
    const repository = new DrizzleRedemptionRepository(broken.db)
    broken.close()

    const results = [
      await repository.reserve({ userId: ana.id, rewardId: rewardId('r-mug'), requestedAt: at }),
      await repository.decide({ id: redemptionId('red-1'), decision: 'approved', decidedBy: boss.id, note: null, decidedAt: at }),
      await repository.listByUser(ana.id),
      await repository.listPending(),
    ]

    expect(results.map((r) => !r.ok && r.error._tag)).toEqual(Array(4).fill('Infrastructure'))
    expect(results.map((r) => !r.ok && 'message' in r.error && r.error.message)).toEqual([
      'Could not reserve the reward',
      'Could not decide the request',
      'Could not list the requests',
      'Could not list the pending requests',
    ])
  })

  it.each([
    ['an inactive reward', 'r-retired', 'Conflict'],
    ['a soft-deleted reward', 'r-gone', 'NotFound'],
    ['a reward that does not exist', 'r-nope', 'NotFound'],
  ])('requesting %s is refused and writes nothing', async (_name, id, tag) => {
    const result = await wire(db).request(ana).execute({ rewardId: rewardId(id) })

    expect(!result.ok && result.error._tag).toBe(tag)
    expect(requestCount(db)).toBe(0)
  })

  it('soft-deleting a reward keeps the row, and requests that point to it still load and can be decided', async () => {
    const { request, remove, mine, decide } = wire(db)
    const reserved = await request(ana).execute({ rewardId: rewardId('r-sticker') })
    if (!reserved.ok) throw new Error('setup failed')

    expect(await remove(boss).execute({ rewardId: rewardId('r-sticker') })).toEqual({ ok: true, value: undefined })

    expect(db.select({ deletedAt: rewards.deletedAt }).from(rewards).where(eq(rewards.id, 'r-sticker')).get()?.deletedAt).toEqual(at)
    const listed = await mine(ana).execute()
    expect(listed.ok && listed.value.map((r) => [r.reward.id, r.reward.name, r.status])).toEqual([['r-sticker', 'Reward r-sticker', 'pending']])
    const rejected = await decide('rejected', boss).execute({ redemptionId: reserved.value.id })
    expect(rejected.ok).toBe(true)
    expect(await balance(db, ana)).toMatchObject({ reserved: 0, available: 350 })
  })

  it('a member gets Unauthorized from the real policies for approve, reject and every catalog change', async () => {
    const { request, decide, create, update, deactivate, remove } = wire(db)
    const reserved = await request(ana).execute({ rewardId: rewardId('r-mug') })
    if (!reserved.ok) throw new Error('setup failed')
    const fields: RewardFieldsInput = { name: 'Free cash', description: '', cost: 1, type: 'cash', stock: null, active: true }

    const results = [
      await decide('approved', leo).execute({ redemptionId: reserved.value.id }),
      await decide('rejected', ana).execute({ redemptionId: reserved.value.id }),
      await create(ana).execute(fields),
      await update(ana).execute({ rewardId: rewardId('r-mug'), fields }),
      await deactivate(ana).execute({ rewardId: rewardId('r-mug') }),
      await remove(ana).execute({ rewardId: rewardId('r-mug') }),
    ]

    expect(results.map((r) => !r.ok && r.error._tag)).toEqual(Array(6).fill('Unauthorized'))
    expect(db.select().from(rewards).where(eq(rewards.id, 'r-mug')).get()).toMatchObject({ cost: 80, active: true, deletedAt: null })
    expect(await balance(db, ana)).toMatchObject({ reserved: 80, spent: 0 })
  })

  it('an admin can create, update and deactivate a reward, and only whitelisted columns are written', async () => {
    const { create, update, deactivate } = wire(db)
    const fields: RewardFieldsInput = { name: 'Team hoodie', description: 'Warm', cost: 300, type: 'merch', stock: 5, active: true }

    const created = await create(boss).execute({ ...fields, label: 'Guaranteed', deletedAt: null } as RewardFieldsInput)
    if (!created.ok) throw new Error('create failed')
    const updated = await update(boss).execute({ rewardId: created.value.id, fields: { ...fields, cost: 250 } })
    const deactivated = await deactivate(boss).execute({ rewardId: created.value.id })

    expect(updated.ok && updated.value.cost).toBe(250)
    expect(deactivated.ok && deactivated.value.active).toBe(false)
    expect(db.select().from(rewards).where(eq(rewards.id, created.value.id)).get()).toMatchObject({
      name: 'Team hoodie',
      cost: 250,
      stock: 5,
      label: 'Example – values set by the company',
      active: false,
      deletedAt: null,
    })
  })
})

describe('concurrent requests on one database file, two connections', () => {
  const path = join(tmpdir(), `kudos-redemption-${randomUUID()}.db`)
  let first: SqliteConnection
  let second: SqliteConnection

  beforeEach(() => {
    first = openSqlite(path)
    applyMigrations(first.db)
    seed(first.db)
    second = openSqlite(path)
  })
  afterEach(() => {
    first.close()
    second.close()
    for (const suffix of ['', '-wal', '-shm']) rmSync(`${path}${suffix}`, { force: true })
  })

  it('two requests that together exceed the balance never both succeed, and available never goes negative', async () => {
    receive(first.db, ana.id, 300)

    const results = await Promise.all([
      wire(first.db).request(ana).execute({ rewardId: rewardId('r-hoodie') }),
      wire(second.db).request(ana).execute({ rewardId: rewardId('r-hoodie') }),
    ])

    expect(results.map((r) => (r.ok ? 'ok' : r.error._tag)).sort()).toEqual(['InsufficientBalance', 'ok'])
    expect(await balance(first.db, ana)).toEqual({ received: 300, reserved: 300, spent: 0, available: 0 })
    expect(stockOf(first.db, 'r-hoodie')).toBe(1)
  })

  it('ten parallel requests for 80 with 350 received: exactly four succeed and available ends at 30', async () => {
    receive(first.db, ana.id, 350)

    const results = await Promise.all(
      Array.from({ length: 10 }, (_, i) => wire(i % 2 === 0 ? first.db : second.db).request(ana).execute({ rewardId: rewardId('r-mug') })),
    )

    expect(results.filter((r) => r.ok)).toHaveLength(4)
    expect(results.filter((r) => !r.ok && r.error._tag === 'InsufficientBalance')).toHaveLength(6)
    expect(await balance(second.db, ana)).toEqual({ received: 350, reserved: 320, spent: 0, available: 30 })
  })

  it('the last unit of a stocked reward goes to one request only', async () => {
    receive(first.db, ana.id, 500)
    receive(first.db, leo.id, 500)

    const results = await Promise.all([
      wire(first.db).request(ana).execute({ rewardId: rewardId('r-sticker') }),
      wire(second.db).request(leo).execute({ rewardId: rewardId('r-sticker') }),
    ])

    expect(results.map((r) => (r.ok ? 'ok' : r.error._tag)).sort()).toEqual(['Conflict', 'ok'])
    expect(stockOf(first.db, 'r-sticker')).toBe(0)
  })

  it('two admins deciding the same request at once: one wins, the other gets Conflict, the balance moves once', async () => {
    receive(first.db, ana.id, 300)
    const reserved = await wire(first.db).request(ana).execute({ rewardId: rewardId('r-hoodie') })
    if (!reserved.ok) throw new Error('setup failed')

    const results = await Promise.all([
      wire(first.db).decide('approved', boss).execute({ redemptionId: reserved.value.id }),
      wire(second.db).decide('rejected', boss).execute({ redemptionId: reserved.value.id }),
    ])

    expect(results.map((r) => (r.ok ? 'ok' : r.error._tag)).sort()).toEqual(['Conflict', 'ok'])
    const after = await balance(first.db, ana)
    expect(after.reserved).toBe(0)
    expect(after.available).toBeGreaterThanOrEqual(0)
    expect(after.spent + after.available).toBe(300)
  })
})
