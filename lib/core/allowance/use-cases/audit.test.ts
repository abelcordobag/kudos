import { describe, expect, it } from 'vitest'
import { Role } from '../../shared/identity'
import { FixedClock } from '../../shared/testing/FixedClock'
import { InMemoryAuditLog } from '../../shared/testing/InMemoryAuditLog'
import { admin, member, signedInAs } from '../../shared/testing/identity'
import type { AllowancePolicy } from '../ports/AllowancePolicy'
import { InMemoryAllowanceSettingRepository } from '../testing/InMemoryAllowanceSettingRepository'
import { SetMonthlyAllowance } from './SetMonthlyAllowance'

const at = new Date('2026-12-14T15:00:00Z')
const adminsSet: AllowancePolicy = { can: (caller, action) => action === 'read' || caller.role === Role.Admin }

describe('SetMonthlyAllowance audit', () => {
  it('records the change by an admin and the attempt by a member', async () => {
    const audit = new InMemoryAuditLog()
    const boss = admin('u-boss')
    const ana = member('u-ana')

    await new SetMonthlyAllowance(signedInAs(boss), adminsSet, new InMemoryAllowanceSettingRepository(), new FixedClock(at), audit).execute({ monthlyAllowance: 120 })
    await new SetMonthlyAllowance(signedInAs(ana), adminsSet, new InMemoryAllowanceSettingRepository(), new FixedClock(at), audit).execute({ monthlyAllowance: 0 })

    expect(audit.entries).toEqual([
      { actorId: boss.id, action: 'allowance.set', targetId: null, outcome: 'ok', at },
      { actorId: ana.id, action: 'allowance.set', targetId: null, outcome: 'Unauthorized', at },
    ])
  })
})
