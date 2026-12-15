import { beforeEach, describe, expect, it } from 'vitest'
import { grantsReward } from '../../redemption/testing/policies'
import { InfrastructureError } from '../../shared/errors'
import type { IdentityProvider } from '../../shared/identity'
import { FixedClock } from '../../shared/testing/FixedClock'
import { InMemoryAuditLog } from '../../shared/testing/InMemoryAuditLog'
import { admin, member, nobodySignedIn, signedInAs } from '../../shared/testing/identity'
import type { RewardFieldsInput } from '../domain/reward'
import type { RewardPolicy } from '../ports/RewardPolicy'
import { aReward, InMemoryRewardRepository, testRewardId } from '../testing/InMemoryRewardRepository'
import { CreateReward } from './CreateReward'
import { DeactivateReward } from './DeactivateReward'
import { DeleteReward } from './DeleteReward'
import { ListAllRewards } from './ListAllRewards'
import { UpdateReward } from './UpdateReward'

const boss = admin('u-boss')
const ana = member('u-ana')
const at = new Date('2026-12-15T15:00:00Z')
const mug = aReward({ id: testRewardId('r-mug') })
const missing = testRewardId('r-missing')
const fields: RewardFieldsInput = { name: 'Team hoodie', description: 'Warm', cost: 300, type: 'merch', stock: 5, active: true }
const allow = grantsReward('manageRewards')
const deny = grantsReward()

describe('reward management', () => {
  let rewards: InMemoryRewardRepository
  let audit: InMemoryAuditLog

  beforeEach(() => {
    rewards = new InMemoryRewardRepository([mug])
    audit = new InMemoryAuditLog()
  })

  const make = (identity: IdentityProvider = signedInAs(boss), policy: RewardPolicy = allow) => {
    const clock = new FixedClock(at)
    return {
      list: new ListAllRewards(identity, policy, rewards),
      create: new CreateReward(identity, policy, rewards, clock, audit),
      update: new UpdateReward(identity, policy, rewards, clock, audit),
      deactivate: new DeactivateReward(identity, policy, rewards, clock, audit),
      remove: new DeleteReward(identity, policy, rewards, clock, audit),
    }
  }

  describe('CreateReward', () => {
    it('stores exactly the whitelisted fields with the example label, never the caller\'s, and audits the new id', async () => {
      const sneaky = { ...fields, id: 'r-mine', label: 'Guaranteed!', deletedAt: null } as RewardFieldsInput

      const result = await make().create.execute(sneaky)

      expect(result.ok && result.value).toEqual({ ...fields, id: 'r-new-1', label: 'Example – values set by the company' })
      expect(rewards.stored.get('r-new-1')?.updatedAt).toEqual(at)
      expect(audit.entries).toEqual([{ actorId: boss.id, action: 'reward.create', targetId: 'r-new-1', outcome: 'ok', at }])
    })

    it('refuses invalid fields with Validation and stores nothing', async () => {
      const result = await make().create.execute({ ...fields, cost: 0 })

      expect(!result.ok && result.error).toMatchObject({ _tag: 'Validation', field: 'cost' })
      expect(rewards.stored.size).toBe(1)
      expect(audit.entries).toEqual([{ actorId: boss.id, action: 'reward.create', targetId: null, outcome: 'Validation', at }])
    })

    it('refuses a caller the policy does not allow', async () => {
      const result = await make(signedInAs(ana), deny).create.execute(fields)

      expect(!result.ok && [result.error._tag, result.error.message]).toEqual(['Unauthorized', 'Only an admin can manage rewards'])
      expect(rewards.stored.size).toBe(1)
    })

    it('audits an anonymous attempt with no actor', async () => {
      await make(nobodySignedIn).create.execute(fields)
      expect(audit.entries).toEqual([{ actorId: null, action: 'reward.create', targetId: null, outcome: 'Unauthorized', at }])
    })
  })

  describe('UpdateReward', () => {
    it('replaces the editable fields and keeps the id and label', async () => {
      const result = await make().update.execute({ rewardId: mug.id, fields })

      expect(result.ok && result.value).toEqual({ ...fields, id: mug.id, label: mug.label })
      expect(rewards.stored.get(mug.id)?.updatedAt).toEqual(at)
      expect(audit.entries).toEqual([{ actorId: boss.id, action: 'reward.update', targetId: mug.id, outcome: 'ok', at }])
    })

    it('refuses invalid fields and leaves the reward unchanged', async () => {
      const result = await make().update.execute({ rewardId: mug.id, fields: { ...fields, type: 'car' } })

      expect(!result.ok && result.error._tag).toBe('Validation')
      expect(rewards.stored.get(mug.id)?.reward).toEqual(mug)
    })

    it('is NotFound for a missing or soft-deleted reward', async () => {
      expect(await make().update.execute({ rewardId: missing, fields })).toMatchObject({ ok: false, error: { _tag: 'NotFound' } })
      await make().remove.execute({ rewardId: mug.id })
      expect(await make().update.execute({ rewardId: mug.id, fields })).toMatchObject({ ok: false, error: { _tag: 'NotFound' } })
    })

    it('refuses a caller the policy does not allow', async () => {
      const result = await make(signedInAs(ana), deny).update.execute({ rewardId: mug.id, fields })
      expect(!result.ok && [result.error._tag, result.error.message]).toEqual(['Unauthorized', 'Only an admin can manage rewards'])
      expect(rewards.stored.get(mug.id)?.reward).toEqual(mug)
    })

    it('audits an anonymous attempt with no actor', async () => {
      await make(nobodySignedIn).update.execute({ rewardId: mug.id, fields })
      expect(audit.entries).toEqual([{ actorId: null, action: 'reward.update', targetId: mug.id, outcome: 'Unauthorized', at }])
    })
  })

  describe('DeactivateReward', () => {
    it('takes the reward out of the catalog without deleting it', async () => {
      const result = await make().deactivate.execute({ rewardId: mug.id })

      expect(result.ok && result.value.active).toBe(false)
      expect(rewards.stored.get(mug.id)?.deletedAt).toBeNull()
      expect(rewards.stored.get(mug.id)?.updatedAt).toEqual(at)
      expect(audit.entries).toEqual([{ actorId: boss.id, action: 'reward.deactivate', targetId: mug.id, outcome: 'ok', at }])
    })

    it('is NotFound for a missing reward', async () => {
      expect(await make().deactivate.execute({ rewardId: missing })).toMatchObject({ ok: false, error: { _tag: 'NotFound' } })
    })

    it('refuses a caller the policy does not allow', async () => {
      const result = await make(signedInAs(ana), deny).deactivate.execute({ rewardId: mug.id })
      expect(!result.ok && [result.error._tag, result.error.message]).toEqual(['Unauthorized', 'Only an admin can manage rewards'])
      expect(rewards.stored.get(mug.id)?.reward.active).toBe(true)
    })

    it('audits an anonymous attempt with no actor', async () => {
      await make(nobodySignedIn).deactivate.execute({ rewardId: mug.id })
      expect(audit.entries).toEqual([{ actorId: null, action: 'reward.deactivate', targetId: mug.id, outcome: 'Unauthorized', at }])
    })
  })

  describe('DeleteReward', () => {
    it('soft-deletes: the row stays, marked, and leaves every list', async () => {
      const result = await make().remove.execute({ rewardId: mug.id })

      expect(result).toEqual({ ok: true, value: undefined })
      expect(rewards.stored.get(mug.id)?.deletedAt).toEqual(at)
      expect(await make().list.execute()).toEqual({ ok: true, value: [] })
      expect(audit.entries).toEqual([{ actorId: boss.id, action: 'reward.delete', targetId: mug.id, outcome: 'ok', at }])
    })

    it('is NotFound the second time', async () => {
      await make().remove.execute({ rewardId: mug.id })
      expect(await make().remove.execute({ rewardId: mug.id })).toMatchObject({ ok: false, error: { _tag: 'NotFound' } })
    })

    it('refuses a caller the policy does not allow', async () => {
      const result = await make(signedInAs(ana), deny).remove.execute({ rewardId: mug.id })
      expect(!result.ok && [result.error._tag, result.error.message]).toEqual(['Unauthorized', 'Only an admin can manage rewards'])
      expect(rewards.stored.get(mug.id)?.deletedAt).toBeNull()
    })

    it('audits an anonymous attempt with no actor', async () => {
      await make(nobodySignedIn).remove.execute({ rewardId: mug.id })
      expect(audit.entries).toEqual([{ actorId: null, action: 'reward.delete', targetId: mug.id, outcome: 'Unauthorized', at }])
    })
  })

  describe('ListAllRewards', () => {
    it('lists active and inactive rewards for an admin', async () => {
      await make().deactivate.execute({ rewardId: mug.id })
      const result = await make().list.execute()
      expect(result.ok && result.value.map((r) => [r.id, r.active])).toEqual([[mug.id, false]])
    })

    it('refuses a caller the policy does not allow', async () => {
      const result = await make(signedInAs(ana), deny).list.execute()
      expect(!result.ok && [result.error._tag, result.error.message]).toEqual(['Unauthorized', 'Only an admin can manage rewards'])
    })

    it('refuses when nobody is signed in', async () => {
      expect(await make(nobodySignedIn).list.execute()).toMatchObject({ ok: false, error: { _tag: 'Unauthorized' } })
    })

    it('returns an Infrastructure error instead of throwing', async () => {
      rewards.failWith = new InfrastructureError('db down')
      expect(await make().list.execute()).toMatchObject({ ok: false, error: { _tag: 'Infrastructure' } })
    })
  })
})
