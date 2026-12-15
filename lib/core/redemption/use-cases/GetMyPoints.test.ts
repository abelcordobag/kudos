import { describe, expect, it } from 'vitest'
import { InfrastructureError } from '../../shared/errors'
import type { UserId } from '../../shared/ids'
import { err, ok } from '../../shared/result'
import { admin, member, nobodySignedIn, signedInAs } from '../../shared/testing/identity'
import { availablePoints, type PointsTotals } from '../domain/points'
import type { PointsLedger } from '../ports/PointsLedger'
import type { RedemptionPolicy } from '../ports/RedemptionPolicy'
import { GetMyPoints } from './GetMyPoints'

const allowAll: RedemptionPolicy = { can: () => true }
const denyAll: RedemptionPolicy = { can: () => false }

class FakeLedger implements PointsLedger {
  readonly asked: UserId[] = []
  constructor(private readonly totals: PointsTotals) {}
  async totalsFor(userId: UserId) {
    this.asked.push(userId)
    return ok(this.totals)
  }
}

describe('availablePoints', () => {
  it('is received − reserved − spent', () => {
    expect(availablePoints({ received: 240, reserved: 50, spent: 100 })).toBe(90)
    expect(availablePoints({ received: 0, reserved: 0, spent: 0 })).toBe(0)
  })
})

describe('GetMyPoints', () => {
  it("returns the caller's own totals and what is available, asking the ledger for the caller only", async () => {
    const ledger = new FakeLedger({ received: 240, reserved: 50, spent: 100 })
    const caller = member('u-sofia')

    const result = await new GetMyPoints(signedInAs(caller), allowAll, ledger).execute()

    expect(result).toEqual({ ok: true, value: { received: 240, reserved: 50, spent: 100, available: 90 } })
    expect(ledger.asked).toEqual([caller.id])
  })

  it('asks the policy for readOwnPoints', async () => {
    const asked: string[] = []
    const policy: RedemptionPolicy = {
      can: (_, action) => {
        asked.push(action)
        return true
      },
    }

    await new GetMyPoints(signedInAs(admin()), policy, new FakeLedger({ received: 0, reserved: 0, spent: 0 })).execute()

    expect(asked).toEqual(['readOwnPoints'])
  })

  it('is Unauthorized without a session, and reads nothing', async () => {
    const ledger = new FakeLedger({ received: 1, reserved: 0, spent: 0 })

    const result = await new GetMyPoints(nobodySignedIn, allowAll, ledger).execute()

    expect(result.ok ? null : result.error._tag).toBe('Unauthorized')
    expect(ledger.asked).toEqual([])
  })

  it('is Unauthorized when the policy denies, and reads nothing', async () => {
    const ledger = new FakeLedger({ received: 1, reserved: 0, spent: 0 })

    const result = await new GetMyPoints(signedInAs(member()), denyAll, ledger).execute()

    expect(result.ok ? null : [result.error._tag, result.error.message]).toEqual(['Unauthorized', 'Not allowed to see points'])
    expect(ledger.asked).toEqual([])
  })

  it('returns the Infrastructure error instead of throwing', async () => {
    const failure = new InfrastructureError('db down')
    const ledger: PointsLedger = { totalsFor: async () => err(failure) }

    expect(await new GetMyPoints(signedInAs(member()), allowAll, ledger).execute()).toEqual({ ok: false, error: failure })
  })
})
