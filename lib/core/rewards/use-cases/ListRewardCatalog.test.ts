import { describe, expect, it } from 'vitest'
import { InfrastructureError } from '../../shared/errors'
import { RewardId } from '../../shared/ids'
import { err, ok } from '../../shared/result'
import { type CatalogReward, EXAMPLE_REWARD_LABEL } from '../domain/reward'
import type { RewardRepository } from '../ports/RewardRepository'
import { ListRewardCatalog } from './ListRewardCatalog'

const rewardId = RewardId('r-1')
if (!rewardId.ok) throw new Error('bad id')

const hoodie: CatalogReward = {
  id: rewardId.value,
  name: 'Team hoodie',
  description: 'Warm hoodie',
  cost: 300,
  type: 'merch',
  stock: 10,
  label: EXAMPLE_REWARD_LABEL,
}

describe('ListRewardCatalog', () => {
  it('returns the active catalog from the repository', async () => {
    const rewards: RewardRepository = { listActive: async () => ok([hoodie]) }

    expect(await new ListRewardCatalog(rewards).execute()).toEqual({ ok: true, value: [hoodie] })
  })

  it('returns the Infrastructure error instead of throwing', async () => {
    const failure = new InfrastructureError('db down')
    const rewards: RewardRepository = { listActive: async () => err(failure) }

    expect(await new ListRewardCatalog(rewards).execute()).toEqual({ ok: false, error: failure })
  })
})
