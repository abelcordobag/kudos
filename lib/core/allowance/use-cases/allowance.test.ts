import { InMemoryAuditLog } from '@/lib/core/shared/testing/InMemoryAuditLog'
import { describe, expect, it } from 'vitest'
import { InMemoryKudoRepository } from '../../kudos/testing/InMemoryKudoRepository'
import { Role } from '../../shared/identity'
import { FixedClock } from '../../shared/testing/FixedClock'
import { admin, member, nobodySignedIn, signedInAs, testUserId } from '../../shared/testing/identity'
import type { AllowancePolicy } from '../ports/AllowancePolicy'
import { InMemoryAllowanceSettingRepository } from '../testing/InMemoryAllowanceSettingRepository'
import { GetMonthlyAllowance } from './GetMonthlyAllowance'
import { GetRemainingAllowance } from './GetRemainingAllowance'
import { SetMonthlyAllowance } from './SetMonthlyAllowance'

const NY = { timeZone: 'America/New_York' }
const person = member('u-person')
const boss = admin('u-boss')
const allowAll: AllowancePolicy = { can: () => true }
const denyAll: AllowancePolicy = { can: () => false }
/** Fake that mirrors the rule under test: only admins may set. */
const adminsSet: AllowancePolicy = { can: (caller, action) => action === 'read' || caller.role === Role.Admin }

const giveAt = async (kudos: InMemoryKudoRepository, iso: string, points: number) => {
  const month = { from: new Date('2000-01-01T00:00:00Z'), to: new Date('2100-01-01T00:00:00Z') }
  const day = { from: new Date(iso), to: new Date(new Date(iso).getTime() + 1) }
  await kudos.insertWithinLimits(
    { senderId: person.id, receiverId: testUserId('u-x'), points, message: 'm', category: 'great_teamwork', createdAt: new Date(iso) },
    { month, day, monthlyAllowance: 10_000, maxPerReceiverPerDay: 99 },
  )
}

describe('GetRemainingAllowance', () => {
  it('returns allowance, given this month, remaining and the reset instant in the company zone', async () => {
    const kudos = new InMemoryKudoRepository()
    await giveAt(kudos, '2026-11-30T15:00:00Z', 40) // last month
    await giveAt(kudos, '2026-12-03T15:00:00Z', 25)
    const clock = new FixedClock(new Date('2026-12-14T15:00:00Z'))
    const useCase = new GetRemainingAllowance(signedInAs(person), allowAll, kudos, new InMemoryAllowanceSettingRepository(100), clock, NY)

    const result = await useCase.execute()

    expect(result).toEqual({
      ok: true,
      value: { month: '2026-12', monthlyAllowance: 100, given: 25, remaining: 75, resetsAt: new Date('2027-01-01T05:00:00Z') },
    })
  })

  it('is back to the full allowance on the first day of a new month', async () => {
    const kudos = new InMemoryKudoRepository()
    await giveAt(kudos, '2026-11-30T15:00:00Z', 90)
    const clock = new FixedClock(new Date('2026-12-01T05:00:00Z'))
    const useCase = new GetRemainingAllowance(signedInAs(person), allowAll, kudos, new InMemoryAllowanceSettingRepository(100), clock, NY)

    const result = await useCase.execute()

    expect(result.ok && result.value.remaining).toBe(100)
  })

  it('returns Unauthorized without a caller or when the policy denies', async () => {
    const args = [new InMemoryKudoRepository(), new InMemoryAllowanceSettingRepository(), new FixedClock(new Date('2026-12-14T15:00:00Z')), NY] as const

    const anonymous = await new GetRemainingAllowance(nobodySignedIn, allowAll, ...args).execute()
    const denied = await new GetRemainingAllowance(signedInAs(person), denyAll, ...args).execute()

    expect(anonymous.ok === false && anonymous.error._tag).toBe('Unauthorized')
    expect(denied.ok === false && denied.error._tag).toBe('Unauthorized')
  })
})

describe('SetMonthlyAllowance', () => {
  const at = new Date('2026-12-14T15:00:00Z')

  it('lets an admin set it, recording who and when', async () => {
    const setting = new InMemoryAllowanceSettingRepository(100)

    const result = await new SetMonthlyAllowance(signedInAs(boss), adminsSet, setting, new FixedClock(at), new InMemoryAuditLog()).execute({ monthlyAllowance: 120 })

    expect(result).toEqual({ ok: true, value: 120 })
    expect(setting.changes).toEqual([{ value: 120, by: boss.id, at }])
  })

  it('returns Unauthorized for a non-admin and changes nothing', async () => {
    const setting = new InMemoryAllowanceSettingRepository(100)

    const result = await new SetMonthlyAllowance(signedInAs(person), adminsSet, setting, new FixedClock(at), new InMemoryAuditLog()).execute({ monthlyAllowance: 120 })

    expect(result.ok === false && result.error._tag).toBe('Unauthorized')
    expect(setting.changes).toHaveLength(0)
  })

  it('asks the policy for the "set" action', async () => {
    const asked: string[] = []
    const policy: AllowancePolicy = { can: (_c, action) => (asked.push(action), true) }

    await new SetMonthlyAllowance(signedInAs(boss), policy, new InMemoryAllowanceSettingRepository(), new FixedClock(at), new InMemoryAuditLog()).execute({ monthlyAllowance: 10 })

    expect(asked).toEqual(['set'])
  })

  it.each([-1, 1001, 12.5])('returns Validation for %d and changes nothing', async (monthlyAllowance) => {
    const setting = new InMemoryAllowanceSettingRepository(100)

    const result = await new SetMonthlyAllowance(signedInAs(boss), adminsSet, setting, new FixedClock(at), new InMemoryAuditLog()).execute({ monthlyAllowance })

    expect(result.ok === false && result.error._tag).toBe('Validation')
    expect(setting.changes).toHaveLength(0)
  })

  it('returns Unauthorized without a caller', async () => {
    const result = await new SetMonthlyAllowance(nobodySignedIn, allowAll, new InMemoryAllowanceSettingRepository(), new FixedClock(at), new InMemoryAuditLog()).execute({
      monthlyAllowance: 10,
    })

    expect(result.ok === false && result.error._tag).toBe('Unauthorized')
  })
})

describe('GetMonthlyAllowance', () => {
  it('returns the setting for an allowed caller, Unauthorized otherwise', async () => {
    const setting = new InMemoryAllowanceSettingRepository(80)

    const allowed = await new GetMonthlyAllowance(signedInAs(person), allowAll, setting).execute()
    const denied = await new GetMonthlyAllowance(signedInAs(person), denyAll, setting).execute()
    const anonymous = await new GetMonthlyAllowance(nobodySignedIn, allowAll, setting).execute()

    expect(allowed).toEqual({ ok: true, value: 80 })
    expect(denied.ok === false && denied.error._tag).toBe('Unauthorized')
    expect(anonymous.ok === false && anonymous.error._tag).toBe('Unauthorized')
  })
})
