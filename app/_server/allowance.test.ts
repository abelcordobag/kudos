import { InMemoryAuditLog } from '@/lib/core/shared/testing/InMemoryAuditLog'
import { describe, expect, it } from 'vitest'
import type { AllowancePolicy } from '@/lib/core/allowance/ports/AllowancePolicy'
import { InMemoryAllowanceSettingRepository } from '@/lib/core/allowance/testing/InMemoryAllowanceSettingRepository'
import { SetMonthlyAllowance } from '@/lib/core/allowance/use-cases/SetMonthlyAllowance'
import { Role } from '@/lib/core/shared/identity'
import { ok } from '@/lib/core/shared/result'
import { FixedClock } from '@/lib/core/shared/testing/FixedClock'
import { admin, member, signedInAs } from '@/lib/core/shared/testing/identity'
import { handleGetRemainingAllowance, handleSetMonthlyAllowance } from './allowance'

const adminsSet: AllowancePolicy = { can: (caller, action) => action === 'read' || caller.role === Role.Admin }
const clock = new FixedClock(new Date('2026-12-14T15:00:00Z'))

describe('setMonthlyAllowance action', () => {
  it('rejects a member calling it directly', async () => {
    const setting = new InMemoryAllowanceSettingRepository(100)

    const result = await handleSetMonthlyAllowance(new SetMonthlyAllowance(signedInAs(member()), adminsSet, setting, clock, new InMemoryAuditLog()), { monthlyAllowance: 500 })

    expect(result.ok === false && result.error.tag).toBe('Unauthorized')
    expect(setting.changes).toHaveLength(0)
  })

  it.each([
    [{ monthlyAllowance: 5000 }, 'monthlyAllowance'],
    [{ monthlyAllowance: '120' }, 'monthlyAllowance'],
    [{ monthlyAllowance: 120, extra: true }, undefined],
  ])('rejects %o', async (input, field) => {
    const setting = new InMemoryAllowanceSettingRepository(100)

    const result = await handleSetMonthlyAllowance(new SetMonthlyAllowance(signedInAs(admin()), adminsSet, setting, clock, new InMemoryAuditLog()), input)

    expect(result.ok === false && result.error.tag).toBe('Validation')
    if (field) expect(result.ok === false && result.error.field).toBe(field)
    expect(setting.changes).toHaveLength(0)
  })

  it('returns the new value for an admin', async () => {
    const setting = new InMemoryAllowanceSettingRepository(100)

    const result = await handleSetMonthlyAllowance(new SetMonthlyAllowance(signedInAs(admin()), adminsSet, setting, clock, new InMemoryAuditLog()), { monthlyAllowance: 120 })

    expect(result).toEqual({ ok: true, data: { monthlyAllowance: 120 } })
  })
})

describe('getRemainingAllowance action', () => {
  it('returns the reset instant as an ISO string', async () => {
    const result = await handleGetRemainingAllowance({
      execute: async () => ok({ month: '2026-12', monthlyAllowance: 100, given: 30, remaining: 70, resetsAt: new Date('2027-01-01T05:00:00Z') }),
    })

    expect(result).toEqual({
      ok: true,
      data: { month: '2026-12', monthlyAllowance: 100, given: 30, remaining: 70, resetsAt: '2027-01-01T05:00:00.000Z' },
    })
  })
})
