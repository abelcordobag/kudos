import { beforeEach, describe, expect, it } from 'vitest'
import { aReward, InMemoryRewardRepository, testRewardId } from '../../rewards/testing/InMemoryRewardRepository'
import { InfrastructureError } from '../../shared/errors'
import type { IdentityProvider } from '../../shared/identity'
import { RedemptionId } from '../../shared/ids'
import { FixedClock } from '../../shared/testing/FixedClock'
import { InMemoryAuditLog } from '../../shared/testing/InMemoryAuditLog'
import { admin, member, nobodySignedIn, signedInAs } from '../../shared/testing/identity'
import { availablePoints } from '../domain/points'
import { ADMIN_NOTE_MAX_LENGTH, type RedemptionDecision } from '../domain/redemption'
import type { RedemptionPolicy } from '../ports/RedemptionPolicy'
import { InMemoryRedemptionRepository } from '../testing/InMemoryRedemptionRepository'
import { grantsRedemption } from '../testing/policies'
import { DecideRedemption } from './DecideRedemption'

const ana = member('u-ana')
const boss = admin('u-boss')
const requestedAt = new Date('2026-12-14T10:00:00Z')
const decidedAt = new Date('2026-12-15T15:00:00Z')
const hoodie = aReward({ id: testRewardId('r-hoodie'), cost: 300, stock: 4 })
const unknown = RedemptionId('red-404')
if (!unknown.ok) throw new Error('bad id')
const unknownId = unknown.value

describe('DecideRedemption', () => {
  let rewards: InMemoryRewardRepository
  let redemptions: InMemoryRedemptionRepository
  let audit: InMemoryAuditLog

  const pending = async () => {
    const reserved = await redemptions.reserve({ userId: ana.id, rewardId: hoodie.id, requestedAt })
    if (!reserved.ok) throw new Error('setup failed')
    return reserved.value.id
  }

  beforeEach(() => {
    rewards = new InMemoryRewardRepository([hoodie])
    redemptions = new InMemoryRedemptionRepository(rewards)
    redemptions.received.set(ana.id, 500)
    audit = new InMemoryAuditLog()
  })

  const decide = (
    decision: RedemptionDecision,
    identity: IdentityProvider = signedInAs(boss),
    policy: RedemptionPolicy = grantsRedemption('decideRedemption'),
  ) => new DecideRedemption(decision, identity, policy, redemptions, new FixedClock(decidedAt), audit)

  it('approving moves the cost from reserved to spent and stores the note', async () => {
    const id = await pending()
    expect(redemptions.totals(ana.id)).toEqual({ received: 500, reserved: 300, spent: 0 })

    const result = await decide('approved').execute({ redemptionId: id, note: '  Enjoy!  ' })

    expect(result.ok && result.value).toMatchObject({ id, status: 'approved', adminNote: 'Enjoy!', decidedAt })
    expect(redemptions.totals(ana.id)).toEqual({ received: 500, reserved: 0, spent: 300 })
    expect(redemptions.stored[0]?.decidedBy).toBe(boss.id)
    expect(rewards.stored.get(hoodie.id)?.reward.stock).toBe(3)
  })

  it('rejecting releases the reservation, restores available and gives the stock unit back', async () => {
    const id = await pending()
    expect(rewards.stored.get(hoodie.id)?.reward.stock).toBe(3)

    const result = await decide('rejected').execute({ redemptionId: id, note: 'Out of season' })

    expect(result.ok && result.value).toMatchObject({ status: 'rejected', adminNote: 'Out of season', decidedAt })
    expect(redemptions.totals(ana.id)).toEqual({ received: 500, reserved: 0, spent: 0 })
    expect(availablePoints(redemptions.totals(ana.id))).toBe(500)
    expect(rewards.stored.get(hoodie.id)?.reward.stock).toBe(4)
  })

  it('stores no note when none is given', async () => {
    const id = await pending()
    const result = await decide('approved').execute({ redemptionId: id })
    expect(result.ok && result.value.adminNote).toBeNull()
  })

  it.each([
    ['approved', 'approved'],
    ['approved', 'rejected'],
    ['rejected', 'approved'],
    ['rejected', 'rejected'],
  ] as const)('a request already %s cannot be %s: Conflict, no balance, stock or note change', async (first, second) => {
    const id = await pending()
    await decide(first).execute({ redemptionId: id })
    const totals = redemptions.totals(ana.id)
    const stock = rewards.stored.get(hoodie.id)?.reward.stock

    const result = await decide(second).execute({ redemptionId: id, note: 'again' })

    expect(!result.ok && [result.error._tag, result.error.message]).toEqual([
      'Conflict',
      `That request was already decided; it can no longer be ${second}`,
    ])
    expect(redemptions.totals(ana.id)).toEqual(totals)
    expect(rewards.stored.get(hoodie.id)?.reward.stock).toBe(stock)
    expect(redemptions.stored[0]?.redemption.adminNote).toBeNull()
  })

  it('a request that does not exist is NotFound', async () => {
    const result = await decide('approved').execute({ redemptionId: unknownId })
    expect(!result.ok && [result.error._tag, result.error.message]).toEqual(['NotFound', 'That request does not exist'])
  })

  it('refuses a note over the maximum before deciding anything', async () => {
    const id = await pending()

    const result = await decide('approved').execute({ redemptionId: id, note: 'x'.repeat(ADMIN_NOTE_MAX_LENGTH + 1) })

    expect(!result.ok && result.error._tag).toBe('Validation')
    expect(redemptions.stored[0]?.redemption.status).toBe('pending')
  })

  it.each(['approved', 'rejected'] as const)('a caller the policy does not allow to decide gets Unauthorized (%s)', async (decision) => {
    const id = await pending()

    const result = await decide(decision, signedInAs(ana), grantsRedemption('requestRedemption', 'listPendingRedemptions')).execute({ redemptionId: id })

    expect(!result.ok && [result.error._tag, result.error.message]).toEqual(['Unauthorized', 'Only an admin can decide redemption requests'])
    expect(redemptions.stored[0]?.redemption.status).toBe('pending')
  })

  it('refuses when nobody is signed in', async () => {
    const id = await pending()
    const result = await decide('approved', nobodySignedIn).execute({ redemptionId: id })
    expect(!result.ok && result.error._tag).toBe('Unauthorized')
  })

  it('returns an Infrastructure error instead of throwing', async () => {
    const id = await pending()
    const failure = new InfrastructureError('db down')
    redemptions.failWith = failure
    expect(await decide('rejected').execute({ redemptionId: id })).toEqual({ ok: false, error: failure })
  })

  it.each([
    ['approved', 'redemption.approve'],
    ['rejected', 'redemption.reject'],
  ] as const)('audits a %s decision as %s, against the request id, never the note', async (decision, action) => {
    const id = await pending()

    await decide(decision).execute({ redemptionId: id, note: 'secret note text' })
    await decide(decision).execute({ redemptionId: id })

    expect(audit.entries).toEqual([
      { actorId: boss.id, action, targetId: id, outcome: 'ok', at: decidedAt },
      { actorId: boss.id, action, targetId: id, outcome: 'Conflict', at: decidedAt },
    ])
  })

  it('audits an anonymous attempt with no actor', async () => {
    const id = await pending()
    await decide('approved', nobodySignedIn).execute({ redemptionId: id })
    expect(audit.entries).toEqual([{ actorId: null, action: 'redemption.approve', targetId: id, outcome: 'Unauthorized', at: decidedAt }])
  })
})
