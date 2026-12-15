import { beforeEach, describe, expect, it } from 'vitest'
import { aReward, InMemoryRewardRepository } from '../../rewards/testing/InMemoryRewardRepository'
import { InfrastructureError } from '../../shared/errors'
import type { UserId } from '../../shared/ids'
import { err } from '../../shared/result'
import { admin, member, nobodySignedIn, signedInAs } from '../../shared/testing/identity'
import { RedemptionStatus } from '../domain/redemption'
import { InMemoryRedemptionRepository } from '../testing/InMemoryRedemptionRepository'
import { grantsRedemption } from '../testing/policies'
import { ListMyRedemptions } from './ListMyRedemptions'
import { ListPendingRedemptions } from './ListPendingRedemptions'

const ana = member('u-ana')
const leo = member('u-leo')
const boss = admin('u-boss')
const mug = aReward({ cost: 10 })
const minute = (m: number) => new Date(Date.UTC(2026, 11, 15, 10, m))

describe('listing redemption requests', () => {
  let redemptions: InMemoryRedemptionRepository

  beforeEach(async () => {
    redemptions = new InMemoryRedemptionRepository(new InMemoryRewardRepository([mug]))
    redemptions.received.set(ana.id, 100)
    redemptions.received.set(leo.id, 100)
    await redemptions.reserve({ userId: ana.id, rewardId: mug.id, requestedAt: minute(1) })
    await redemptions.reserve({ userId: leo.id, rewardId: mug.id, requestedAt: minute(2) })
    await redemptions.reserve({ userId: ana.id, rewardId: mug.id, requestedAt: minute(3) })
    const first = redemptions.stored[0]?.redemption.id
    if (!first) throw new Error('setup failed')
    await redemptions.decide({ id: first, decision: RedemptionStatus.Approved, decidedBy: boss.id, note: null, decidedAt: minute(4) })
  })

  describe('ListMyRedemptions', () => {
    it("returns only the caller's own requests, newest first, decided or not", async () => {
      const result = await new ListMyRedemptions(signedInAs(ana), grantsRedemption('listOwnRedemptions'), redemptions).execute()

      expect(result.ok && result.value.map((r) => [r.requester.id, r.status])).toEqual([
        [ana.id, 'pending'],
        [ana.id, 'approved'],
      ])
    })

    it('refuses a caller the policy does not allow', async () => {
      const result = await new ListMyRedemptions(signedInAs(ana), grantsRedemption('listPendingRedemptions'), redemptions).execute()
      expect(!result.ok && [result.error._tag, result.error.message]).toEqual(['Unauthorized', 'Not allowed to see redemption requests'])
    })

    it('refuses when nobody is signed in', async () => {
      const result = await new ListMyRedemptions(nobodySignedIn, grantsRedemption('listOwnRedemptions'), redemptions).execute()
      expect(!result.ok && result.error._tag).toBe('Unauthorized')
    })

    it('returns an Infrastructure error instead of throwing', async () => {
      redemptions.failWith = new InfrastructureError('db down')
      const result = await new ListMyRedemptions(signedInAs(ana), grantsRedemption('listOwnRedemptions'), redemptions).execute()
      expect(!result.ok && result.error._tag).toBe('Infrastructure')
    })
  })

  describe('ListPendingRedemptions', () => {
    /** The fake's ledger, counting reads per person. */
    const countingLedger = () => {
      const reads: string[] = []
      return {
        reads,
        totalsFor: (userId: UserId) => {
          reads.push(userId)
          return redemptions.totalsFor(userId)
        },
      }
    }

    it("returns everyone's pending requests, oldest first, with what each requester can still redeem", async () => {
      // ana: 100 received − 10 pending − 10 spent = 80; leo: 100 − 10 pending = 90
      const result = await new ListPendingRedemptions(signedInAs(boss), grantsRedemption('listPendingRedemptions'), redemptions, redemptions).execute()

      expect(result.ok && result.value.map((p) => [p.request.requester.id, p.request.status, p.requesterAvailable])).toEqual([
        [leo.id, 'pending', 90],
        [ana.id, 'pending', 80],
      ])
    })

    it('reads each requester’s points once, however many requests they have pending', async () => {
      await redemptions.reserve({ userId: leo.id, rewardId: mug.id, requestedAt: minute(5) })
      const ledger = countingLedger()

      const result = await new ListPendingRedemptions(signedInAs(boss), grantsRedemption('listPendingRedemptions'), redemptions, ledger).execute()

      expect(result.ok && result.value.map((p) => [p.request.requester.id, p.requesterAvailable])).toEqual([
        [leo.id, 80],
        [ana.id, 80],
        [leo.id, 80],
      ])
      expect(ledger.reads).toEqual([leo.id, ana.id])
    })

    it('returns no requests and reads no points when nothing is pending', async () => {
      const empty = new InMemoryRedemptionRepository(new InMemoryRewardRepository([mug]))
      const ledger = countingLedger()
      const result = await new ListPendingRedemptions(signedInAs(boss), grantsRedemption('listPendingRedemptions'), empty, ledger).execute()
      expect(result).toEqual({ ok: true, value: [] })
      expect(ledger.reads).toEqual([])
    })

    it('returns an Infrastructure error when the points cannot be read', async () => {
      const failing = { totalsFor: async () => err(new InfrastructureError('db down')) }
      const result = await new ListPendingRedemptions(signedInAs(boss), grantsRedemption('listPendingRedemptions'), redemptions, failing).execute()
      expect(!result.ok && result.error._tag).toBe('Infrastructure')
    })

    it('returns an Infrastructure error when the requests cannot be read, before reading any points', async () => {
      const ledger = countingLedger()
      redemptions.failWith = new InfrastructureError('db down')
      const result = await new ListPendingRedemptions(signedInAs(boss), grantsRedemption('listPendingRedemptions'), redemptions, ledger).execute()
      expect(!result.ok && result.error._tag).toBe('Infrastructure')
      expect(ledger.reads).toEqual([])
    })

    it('refuses a caller the policy does not allow, before reading anything', async () => {
      const ledger = countingLedger()
      const result = await new ListPendingRedemptions(signedInAs(ana), grantsRedemption('listOwnRedemptions'), redemptions, ledger).execute()
      expect(!result.ok && [result.error._tag, result.error.message]).toEqual(['Unauthorized', 'Only an admin can see pending requests'])
      expect(ledger.reads).toEqual([])
    })

    it('refuses when nobody is signed in', async () => {
      const result = await new ListPendingRedemptions(nobodySignedIn, grantsRedemption('listPendingRedemptions'), redemptions, redemptions).execute()
      expect(!result.ok && result.error._tag).toBe('Unauthorized')
    })
  })
})
