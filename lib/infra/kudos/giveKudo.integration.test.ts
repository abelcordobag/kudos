// The limits live in the adapter's transaction, so the rules are also run
// end to end: real use-cases, real Drizzle adapters on in-memory SQLite, real
// role policies. Only the IdentityProvider and the Clock are fakes.
import { InMemoryAuditLog } from '@/lib/core/shared/testing/InMemoryAuditLog'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { GetRemainingAllowance } from '@/lib/core/allowance/use-cases/GetRemainingAllowance'
import { SetMonthlyAllowance } from '@/lib/core/allowance/use-cases/SetMonthlyAllowance'
import { GiveKudo, type GiveKudoInput } from '@/lib/core/kudos/use-cases/GiveKudo'
import type { Caller } from '@/lib/core/shared/identity'
import { FixedClock } from '@/lib/core/shared/testing/FixedClock'
import { admin, member, signedInAs, testUserId } from '@/lib/core/shared/testing/identity'
import { DrizzleAllowanceSettingRepository } from '@/lib/infra/allowance/DrizzleAllowanceSettingRepository'
import { RoleAllowancePolicy } from '@/lib/infra/allowance/RoleAllowancePolicy'
import type { SqliteConnection } from '@/lib/infra/shared/db/connection'
import { insertUsers } from '@/lib/infra/shared/db/testing/fixtures'
import { inMemoryDatabase } from '@/lib/infra/shared/db/testing/inMemoryDatabase'
import { DrizzleUserRepository } from '@/lib/infra/user/DrizzleUserRepository'
import { DrizzleKudoRepository } from './DrizzleKudoRepository'
import { RoleKudoPolicy } from './RoleKudoPolicy'

const config = { timeZone: 'America/New_York' }
const sender = member('u-sender')
const boss = admin('u-boss')
const receiverId = testUserId('u-receiver')
const otherId = testUserId('u-other')

describe('kudo and allowance rules against the Drizzle adapters', () => {
  let connection: SqliteConnection
  let clock: FixedClock

  beforeEach(() => {
    connection = inMemoryDatabase()
    insertUsers(connection.db, [sender.id, boss.id, receiverId, otherId], [boss.id])
    clock = new FixedClock(new Date('2026-12-14T15:00:00Z'))
  })
  afterEach(() => connection.close())

  const giveAs = (caller: Caller) =>
    new GiveKudo(
      signedInAs(caller),
      new RoleKudoPolicy(),
      new DrizzleUserRepository(connection.db),
      new DrizzleKudoRepository(connection.db),
      new DrizzleAllowanceSettingRepository(connection.db),
      clock,
      config,
      new InMemoryAuditLog(),
    )
  const remainingFor = (caller: Caller) =>
    new GetRemainingAllowance(
      signedInAs(caller),
      new RoleAllowancePolicy(),
      new DrizzleKudoRepository(connection.db),
      new DrizzleAllowanceSettingRepository(connection.db),
      clock,
      config,
    )
  const setAllowanceAs = (caller: Caller) =>
    new SetMonthlyAllowance(signedInAs(caller), new RoleAllowancePolicy(), new DrizzleAllowanceSettingRepository(connection.db), clock, new InMemoryAuditLog())

  const kudo = (over: Partial<GiveKudoInput> = {}): GiveKudoInput => ({
    receiverId,
    points: 5,
    message: 'Thanks!',
    category: 'saved_the_day',
    ...over,
  })

  it('allows the 3rd kudo of the day to the same person, returns DailyLimitReached on the 4th, allows one the next day', async () => {
    const give = giveAs(sender)

    const results = []
    for (let i = 0; i < 4; i++) results.push(await give.execute(kudo()))
    clock.set(new Date('2026-12-15T15:00:00Z'))
    const nextDay = await give.execute(kudo())

    expect(results.slice(0, 3).every((r) => r.ok)).toBe(true)
    expect(results[3]?.ok === false && results[3].error._tag).toBe('DailyLimitReached')
    expect(nextDay.ok).toBe(true)
  })

  it('returns AllowanceExceeded above the remaining allowance and leaves it unchanged', async () => {
    const give = giveAs(sender)
    await give.execute(kudo({ points: 50 }))
    await give.execute(kudo({ points: 40, receiverId: otherId }))

    const result = await give.execute(kudo({ points: 15, receiverId: otherId }))
    const remaining = await remainingFor(sender).execute()

    expect(result.ok === false && result.error._tag).toBe('AllowanceExceeded')
    expect(remaining.ok && remaining.value).toMatchObject({ given: 90, remaining: 10 })
  })

  it('resets the allowance on day 1 of the new month in the company zone, without rollover', async () => {
    clock.set(new Date('2026-11-20T15:00:00Z'))
    await giveAs(sender).execute(kudo({ points: 30 }))

    clock.set(new Date('2026-12-01T03:00:00Z')) // Nov 30, 22:00 in New York
    const lateNovember = await remainingFor(sender).execute()
    clock.set(new Date('2026-12-01T05:00:00Z')) // Dec 1, 00:00 in New York
    const december = await remainingFor(sender).execute()

    expect(lateNovember.ok && lateNovember.value.remaining).toBe(70)
    expect(december.ok && december.value).toMatchObject({ month: '2026-12', given: 0, remaining: 100 })
  })

  it('a non-admin setting the allowance gets Unauthorized; an admin setting 120 makes remaining = 120 − given', async () => {
    await giveAs(sender).execute(kudo({ points: 30 }))

    const denied = await setAllowanceAs(sender).execute({ monthlyAllowance: 500 })
    const allowed = await setAllowanceAs(boss).execute({ monthlyAllowance: 120 })
    const remaining = await remainingFor(sender).execute()

    expect(denied.ok === false && denied.error._tag).toBe('Unauthorized')
    expect(allowed).toEqual({ ok: true, value: 120 })
    expect(remaining.ok && remaining.value).toMatchObject({ monthlyAllowance: 120, given: 30, remaining: 90 })
  })

  it('returns SelfKudo for a kudo to oneself and stores nothing', async () => {
    const result = await giveAs(sender).execute(kudo({ receiverId: sender.id }))
    const remaining = await remainingFor(sender).execute()

    expect(result.ok === false && result.error._tag).toBe('SelfKudo')
    expect(remaining.ok && remaining.value.given).toBe(0)
  })
})
