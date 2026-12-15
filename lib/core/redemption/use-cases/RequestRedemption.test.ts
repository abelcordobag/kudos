import { beforeEach, describe, expect, it } from 'vitest'
import { aReward, InMemoryRewardRepository, testRewardId } from '../../rewards/testing/InMemoryRewardRepository'
import { InfrastructureError } from '../../shared/errors'
import type { IdentityProvider } from '../../shared/identity'
import { FixedClock } from '../../shared/testing/FixedClock'
import { InMemoryAuditLog } from '../../shared/testing/InMemoryAuditLog'
import { member, nobodySignedIn, signedInAs } from '../../shared/testing/identity'
import { availablePoints } from '../domain/points'
import type { RedemptionPolicy } from '../ports/RedemptionPolicy'
import { InMemoryRedemptionRepository } from '../testing/InMemoryRedemptionRepository'
import { grantsRedemption } from '../testing/policies'
import { RequestRedemption } from './RequestRedemption'

const ana = member('u-ana')
const at = new Date('2026-12-15T15:00:00Z')
const mug = aReward({ id: testRewardId('r-mug'), cost: 80 })
const hoodie = aReward({ id: testRewardId('r-hoodie'), name: 'Team hoodie', cost: 300, stock: 2 })
const retired = aReward({ id: testRewardId('r-retired'), active: false })
const gone = aReward({ id: testRewardId('r-gone') })
const soldOut = aReward({ id: testRewardId('r-sold-out'), stock: 0 })

describe('RequestRedemption', () => {
  let rewards: InMemoryRewardRepository
  let redemptions: InMemoryRedemptionRepository
  let audit: InMemoryAuditLog

  beforeEach(async () => {
    rewards = new InMemoryRewardRepository([mug, hoodie, retired, gone, soldOut])
    await rewards.softDelete(gone.id, at)
    redemptions = new InMemoryRedemptionRepository(rewards)
    redemptions.received.set(ana.id, 350)
    audit = new InMemoryAuditLog()
  })

  const request = (identity: IdentityProvider = signedInAs(ana), policy: RedemptionPolicy = grantsRedemption('requestRedemption')) =>
    new RequestRedemption(identity, policy, redemptions, new FixedClock(at), audit)

  it('creates a pending request for the reward cost: reserved up, available down, spent unchanged', async () => {
    const before = redemptions.totals(ana.id)

    const result = await request().execute({ rewardId: mug.id })

    expect(result.ok && result.value).toMatchObject({
      requester: { id: ana.id },
      reward: { id: mug.id, name: mug.name, type: 'merch' },
      points: 80,
      status: 'pending',
      adminNote: null,
      requestedAt: at,
      decidedAt: null,
    })
    const after = redemptions.totals(ana.id)
    expect(after.reserved).toBe(before.reserved + 80)
    expect(availablePoints(after)).toBe(availablePoints(before) - 80)
    expect(after.spent).toBe(before.spent)
  })

  it('takes one unit of a stocked reward', async () => {
    await request().execute({ rewardId: hoodie.id })
    expect(rewards.stored.get(hoodie.id)?.reward.stock).toBe(1)
  })

  it('refuses a reward that costs more than available with InsufficientBalance and creates no request', async () => {
    redemptions.received.set(ana.id, 79)

    const result = await request().execute({ rewardId: mug.id })

    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error._tag).toBe('InsufficientBalance')
      expect(result.error.message).toBe('You have 79 points available')
      expect(result.error).toMatchObject({ available: 79 })
    }
    expect(redemptions.stored).toHaveLength(0)
  })

  it('counts pending requests against the balance: a second request that no longer fits is refused', async () => {
    expect((await request().execute({ rewardId: hoodie.id })).ok).toBe(true)

    const second = await request().execute({ rewardId: mug.id })

    expect(!second.ok && second.error._tag).toBe('InsufficientBalance')
    expect(availablePoints(redemptions.totals(ana.id))).toBe(50)
  })

  it.each([
    ['an inactive reward', retired.id, 'Conflict', 'That reward is not available right now'],
    ['an out-of-stock reward', soldOut.id, 'Conflict', 'That reward is out of stock'],
    ['a soft-deleted reward', gone.id, 'NotFound', 'That reward does not exist'],
    ['a reward that never existed', testRewardId('r-nope'), 'NotFound', 'That reward does not exist'],
  ])('refuses %s and changes nothing', async (_name, rewardId, tag, message) => {
    const result = await request().execute({ rewardId })

    expect(!result.ok && [result.error._tag, result.error.message]).toEqual([tag, message])
    expect(redemptions.stored).toHaveLength(0)
    expect(rewards.stored.get(soldOut.id)?.reward.stock).toBe(0)
  })

  it('refuses a caller the policy does not allow, without reserving', async () => {
    const result = await request(signedInAs(ana), grantsRedemption('readOwnPoints', 'listOwnRedemptions')).execute({ rewardId: mug.id })

    expect(!result.ok && [result.error._tag, result.error.message]).toEqual(['Unauthorized', 'Not allowed to redeem rewards'])
    expect(redemptions.stored).toHaveLength(0)
  })

  it('refuses when nobody is signed in', async () => {
    const result = await request(nobodySignedIn).execute({ rewardId: mug.id })
    expect(!result.ok && result.error._tag).toBe('Unauthorized')
    expect(redemptions.stored).toHaveLength(0)
  })

  it('returns an Infrastructure error instead of throwing', async () => {
    const failure = new InfrastructureError('db down')
    redemptions.failWith = failure
    expect(await request().execute({ rewardId: mug.id })).toEqual({ ok: false, error: failure })
  })

  it('audits a success against the new request id', async () => {
    const result = await request().execute({ rewardId: mug.id })

    expect(audit.entries).toEqual([{ actorId: ana.id, action: 'redemption.request', targetId: result.ok && result.value.id, outcome: 'ok', at }])
  })

  it('audits a refusal against the reward id, with the error tag', async () => {
    redemptions.received.set(ana.id, 0)
    await request().execute({ rewardId: mug.id })

    expect(audit.entries).toEqual([{ actorId: ana.id, action: 'redemption.request', targetId: mug.id, outcome: 'InsufficientBalance', at }])
  })

  it('audits an anonymous attempt with no actor', async () => {
    await request(nobodySignedIn).execute({ rewardId: mug.id })
    expect(audit.entries).toEqual([{ actorId: null, action: 'redemption.request', targetId: mug.id, outcome: 'Unauthorized', at }])
  })
})
