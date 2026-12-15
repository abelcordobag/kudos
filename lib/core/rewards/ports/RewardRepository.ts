import type { InfrastructureError } from '../../shared/errors'
import type { Result } from '../../shared/result'
import type { CatalogReward } from '../domain/reward'

/**
 * Rewards storage. Soft-deleted rewards do not exist for any method. The
 * rewards and redemption work orders add the writes (create, edit, archive,
 * reserve stock) to this port.
 */
export interface RewardRepository {
  /** Active rewards, cheapest first (ties by name). */
  listActive(): Promise<Result<readonly CatalogReward[], InfrastructureError>>
}
