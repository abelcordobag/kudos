// Catalog actions called directly. Unknown fields are ignored (the work order
// says so), invalid values are refused by the use-case, and only an admin may
// change anything.
import { beforeEach, describe, expect, it } from 'vitest'
import { grantsReward } from '@/lib/core/redemption/testing/policies'
import type { RewardPolicy } from '@/lib/core/rewards/ports/RewardPolicy'
import { aReward, InMemoryRewardRepository, testRewardId } from '@/lib/core/rewards/testing/InMemoryRewardRepository'
import { CreateReward } from '@/lib/core/rewards/use-cases/CreateReward'
import { DeactivateReward } from '@/lib/core/rewards/use-cases/DeactivateReward'
import { DeleteReward } from '@/lib/core/rewards/use-cases/DeleteReward'
import { ListAllRewards } from '@/lib/core/rewards/use-cases/ListAllRewards'
import { UpdateReward } from '@/lib/core/rewards/use-cases/UpdateReward'
import { FixedClock } from '@/lib/core/shared/testing/FixedClock'
import { InMemoryAuditLog } from '@/lib/core/shared/testing/InMemoryAuditLog'
import { admin, member, signedInAs } from '@/lib/core/shared/testing/identity'
import { handleCreateReward, handleDeactivateReward, handleDeleteReward, handleListAllRewards, handleUpdateReward } from './rewards'

const boss = admin('u-boss')
const ana = member('u-ana')
const clock = new FixedClock(new Date('2026-12-15T15:00:00Z'))
const mug = aReward({ id: testRewardId('r-mug') })
const input = { name: 'Team hoodie', description: 'Warm', cost: 300, type: 'merch', stock: 5, active: true }

describe('reward actions', () => {
  let rewards: InMemoryRewardRepository

  beforeEach(() => {
    rewards = new InMemoryRewardRepository([mug])
  })

  const as = (caller = boss, policy: RewardPolicy = caller === boss ? grantsReward('manageRewards') : grantsReward()) => ({
    list: new ListAllRewards(signedInAs(caller), policy, rewards),
    create: new CreateReward(signedInAs(caller), policy, rewards, clock, new InMemoryAuditLog()),
    update: new UpdateReward(signedInAs(caller), policy, rewards, clock, new InMemoryAuditLog()),
    deactivate: new DeactivateReward(signedInAs(caller), policy, rewards, clock, new InMemoryAuditLog()),
    remove: new DeleteReward(signedInAs(caller), policy, rewards, clock, new InMemoryAuditLog()),
  })

  it('creates a reward from the six editable fields and ignores any other field', async () => {
    const result = await handleCreateReward(as().create, { ...input, id: 'r-chosen', label: 'Guaranteed!', deletedAt: null, role: 'admin' })

    expect(result).toEqual({ ok: true, data: { ...input, id: 'r-new-1', label: 'Example – values set by the company' } })
  })

  it('defaults an omitted description, stock and active flag', async () => {
    const result = await handleCreateReward(as().create, { name: 'Mug', cost: 50, type: 'merch' })
    expect(result.ok && result.data).toMatchObject({ description: '', stock: null, active: true })
  })

  it.each([
    ['a zero cost', { cost: 0 }, 'cost'],
    ['a fractional cost', { cost: 2.5 }, 'cost'],
    ['negative stock', { stock: -1 }, 'stock'],
    ['an unknown type', { type: 'car' }, 'type'],
  ])('refuses %s, called directly, with the field named', async (_name, change, field) => {
    const result = await handleCreateReward(as().create, { ...input, ...change })

    expect(result.ok === false && [result.error.tag, result.error.field]).toEqual(['Validation', field])
    expect(rewards.stored.size).toBe(1)
  })

  it('refuses a value of the wrong shape before the use-case', async () => {
    expect(await handleCreateReward(as().create, { ...input, cost: '300' })).toMatchObject({ ok: false, error: { tag: 'Validation', field: 'cost' } })
  })

  it('a member calling any catalog change directly gets Unauthorized and nothing changes', async () => {
    const member_ = as(ana)
    const results = [
      await handleListAllRewards(member_.list),
      await handleCreateReward(member_.create, input),
      await handleUpdateReward(member_.update, { rewardId: 'r-mug', ...input }),
      await handleDeactivateReward(member_.deactivate, { rewardId: 'r-mug' }),
      await handleDeleteReward(member_.remove, { rewardId: 'r-mug' }),
    ]

    expect(results.map((r) => r.ok === false && r.error.tag)).toEqual(Array(5).fill('Unauthorized'))
    expect(rewards.stored.get(mug.id)).toEqual({ reward: mug, deletedAt: null, updatedAt: null })
  })

  it('updates, deactivates and deletes by id', async () => {
    expect(await handleUpdateReward(as().update, { rewardId: 'r-mug', ...input, cost: 99 })).toMatchObject({ ok: true, data: { id: 'r-mug', cost: 99 } })
    expect(await handleDeactivateReward(as().deactivate, { rewardId: 'r-mug' })).toMatchObject({ ok: true, data: { active: false } })
    expect(await handleDeleteReward(as().remove, { rewardId: 'r-mug' })).toEqual({ ok: true, data: { id: 'r-mug' } })
    expect(await handleDeleteReward(as().remove, { rewardId: 'r-mug' })).toMatchObject({ ok: false, error: { tag: 'NotFound' } })
  })

  it('refuses an empty id and extra fields on deactivate and delete', async () => {
    expect(await handleUpdateReward(as().update, { rewardId: '', ...input })).toMatchObject({ ok: false, error: { field: 'rewardId' } })
    expect(await handleDeactivateReward(as().deactivate, { rewardId: '' })).toMatchObject({ ok: false, error: { field: 'rewardId' } })
    expect(await handleDeleteReward(as().remove, { rewardId: 'r-mug', hard: true })).toMatchObject({ ok: false, error: { field: 'hard' } })
  })

  it('lists every reward for an admin', async () => {
    expect(await handleListAllRewards(as().list)).toEqual({ ok: true, data: [mug] })
  })
})
