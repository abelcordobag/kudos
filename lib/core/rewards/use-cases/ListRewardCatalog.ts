import type { InfrastructureError } from '../../shared/errors'
import type { Result } from '../../shared/result'
import type { CatalogReward } from '../domain/reward'
import type { RewardRepository } from '../ports/RewardRepository'

/**
 * The reward catalog as anyone sees it (the welcome page's reward shop).
 * Public: the catalog is the same for everyone and says nothing about the
 * viewer, so it runs before sign-in with no policy. Redeeming is a separate,
 * policy-checked use-case.
 */
export class ListRewardCatalog {
  constructor(private readonly rewards: RewardRepository) {}

  execute(): Promise<Result<readonly CatalogReward[], InfrastructureError>> {
    return this.rewards.listActive()
  }
}
