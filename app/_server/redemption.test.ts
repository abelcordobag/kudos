// Server actions called directly, with input the UI would never send. Every
// rule must still be rejected: by the schema (shape) or by the use-case (rules).
import { beforeEach, describe, expect, it } from 'vitest'
import { InMemoryRedemptionRepository } from '@/lib/core/redemption/testing/InMemoryRedemptionRepository'
import { grantsRedemption } from '@/lib/core/redemption/testing/policies'
import { DecideRedemption } from '@/lib/core/redemption/use-cases/DecideRedemption'
import { ListMyRedemptions } from '@/lib/core/redemption/use-cases/ListMyRedemptions'
import { ListPendingRedemptions } from '@/lib/core/redemption/use-cases/ListPendingRedemptions'
import { RequestRedemption } from '@/lib/core/redemption/use-cases/RequestRedemption'
import { aReward, InMemoryRewardRepository, testRewardId } from '@/lib/core/rewards/testing/InMemoryRewardRepository'
import { InfrastructureError } from '@/lib/core/shared/errors'
import { FixedClock } from '@/lib/core/shared/testing/FixedClock'
import { InMemoryAuditLog } from '@/lib/core/shared/testing/InMemoryAuditLog'
import { admin, member, signedInAs } from '@/lib/core/shared/testing/identity'
import { handleDecideRedemption, handleListMyRedemptions, handleListPendingRedemptions, handleRequestRedemption } from './redemption'

const ana = member('u-ana')
const boss = admin('u-boss')
const at = new Date('2026-12-15T15:00:00Z')
const hoodie = aReward({ id: testRewardId('r-hoodie'), name: 'Team hoodie', cost: 300 })

describe('redemption actions', () => {
  let redemptions: InMemoryRedemptionRepository

  beforeEach(() => {
    redemptions = new InMemoryRedemptionRepository(new InMemoryRewardRepository([hoodie]))
    redemptions.received.set(ana.id, 100)
  })

  const request = () => new RequestRedemption(signedInAs(ana), grantsRedemption('requestRedemption'), redemptions, new FixedClock(at), new InMemoryAuditLog())
  const decide = (decision: 'approved' | 'rejected') =>
    new DecideRedemption(decision, signedInAs(ana), grantsRedemption(), redemptions, new FixedClock(at), new InMemoryAuditLog())

  it('refuses a reward the person cannot afford, even when called directly: the cost is the server’s, not the input’s', async () => {
    const result = await handleRequestRedemption(request(), { rewardId: 'r-hoodie' })

    expect(result).toEqual({ ok: false, error: { tag: 'InsufficientBalance', message: 'You have 100 points available' } })
    expect(redemptions.stored).toHaveLength(0)
  })

  it.each([
    ['a cost', { rewardId: 'r-hoodie', points: 1 }, 'points'],
    ['a requester', { rewardId: 'r-hoodie', userId: 'u-boss' }, 'userId'],
    ['a status', { rewardId: 'r-hoodie', status: 'approved' }, 'status'],
  ])('refuses %s in the input instead of using it', async (_name, input, field) => {
    const result = await handleRequestRedemption(request(), input)

    expect(result.ok === false && [result.error.tag, result.error.field]).toEqual(['Validation', field])
    expect(redemptions.stored).toHaveLength(0)
  })

  it('refuses an empty reward id', async () => {
    expect(await handleRequestRedemption(request(), { rewardId: ' ' })).toEqual({
      ok: false,
      error: { tag: 'Validation', message: 'Choose a reward', field: 'rewardId' },
    })
  })

  it('returns the created request as plain data', async () => {
    redemptions.received.set(ana.id, 300)

    const result = await handleRequestRedemption(request(), { rewardId: 'r-hoodie' })

    expect(result).toEqual({
      ok: true,
      data: {
        id: 'red-1',
        requester: { id: ana.id, name: `Person ${ana.id}` },
        reward: { id: 'r-hoodie', name: 'Team hoodie', type: 'merch' },
        points: 300,
        status: 'pending',
        adminNote: null,
        requestedAt: at.toISOString(),
        decidedAt: null,
      },
    })
  })

  it('a member calling approve or reject directly gets Unauthorized', async () => {
    redemptions.received.set(ana.id, 300)
    await handleRequestRedemption(request(), { rewardId: 'r-hoodie' })

    for (const decision of ['approved', 'rejected'] as const) {
      const result = await handleDecideRedemption(decide(decision), { redemptionId: 'red-1', note: 'self-approved' })
      expect(result.ok === false && result.error.tag).toBe('Unauthorized')
    }
    expect(redemptions.stored[0]?.redemption.status).toBe('pending')
  })

  it('passes the note and maps the decided request', async () => {
    redemptions.received.set(ana.id, 300)
    await handleRequestRedemption(request(), { rewardId: 'r-hoodie' })
    const useCase = new DecideRedemption('approved', signedInAs(boss), grantsRedemption('decideRedemption'), redemptions, new FixedClock(at), new InMemoryAuditLog())

    const result = await handleDecideRedemption(useCase, { redemptionId: 'red-1', note: 'Enjoy' })

    expect(result.ok && [result.data.status, result.data.adminNote, result.data.decidedAt]).toEqual(['approved', 'Enjoy', at.toISOString()])
  })

  it('refuses extra fields and an empty id on a decision', async () => {
    const useCase = decide('approved')
    expect(await handleDecideRedemption(useCase, { redemptionId: 'red-1', status: 'approved' })).toMatchObject({ ok: false, error: { field: 'status' } })
    expect(await handleDecideRedemption(useCase, { redemptionId: '' })).toMatchObject({ ok: false, error: { field: 'redemptionId' } })
  })

  it('lists: own requests and pending requests, and hides an Infrastructure message', async () => {
    const mine = new ListMyRedemptions(signedInAs(ana), grantsRedemption('listOwnRedemptions'), redemptions)
    const pending = new ListPendingRedemptions(signedInAs(boss), grantsRedemption('listPendingRedemptions'), redemptions, redemptions)
    expect(await handleListMyRedemptions(mine)).toEqual({ ok: true, data: [] })
    expect(await handleListPendingRedemptions(pending)).toEqual({ ok: true, data: [] })

    redemptions.received.set(ana.id, 400)
    await handleRequestRedemption(request(), { rewardId: 'r-hoodie' })
    const listed = await handleListPendingRedemptions(pending)
    expect(listed.ok && listed.data.map((p) => [p.requester.id, p.reward.name, p.points, p.status, p.requestedAt, p.requesterAvailable])).toEqual([
      [ana.id, 'Team hoodie', 300, 'pending', at.toISOString(), 100],
    ])

    redemptions.failWith = new InfrastructureError('SQLITE_IOERR /data/kudos.db')
    expect(await handleListMyRedemptions(mine)).toEqual({ ok: false, error: { tag: 'Infrastructure', message: 'Something went wrong. Please try again.' } })
  })
})
