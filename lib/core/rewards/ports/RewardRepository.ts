import type { InfrastructureError, NotFoundError } from '../../shared/errors'
import type { RewardId } from '../../shared/ids'
import type { Result } from '../../shared/result'
import type { CatalogReward, Reward, RewardFields } from '../domain/reward'

/**
 * Rewards storage. Soft-deleted rewards do not exist for any method: reading,
 * updating or deleting one is NotFound. Nothing is ever hard-deleted, so
 * redemption requests that point to a deleted reward still load.
 */
export interface RewardRepository {
  /** Active rewards, cheapest first (ties by name). */
  listActive(): Promise<Result<readonly CatalogReward[], InfrastructureError>>
  /** Every reward that is not deleted, active or not, cheapest first. */
  listAll(): Promise<Result<readonly Reward[], InfrastructureError>>
  /** Stores a new reward with exactly these fields (no label). */
  /** Stores the fields with the given catalog label (see EXAMPLE_REWARD_LABEL). */
  create(fields: RewardFields, label: string | null, at: Date): Promise<Result<Reward, InfrastructureError>>
  /** Replaces the editable fields; the label and the creation time are kept. */
  update(id: RewardId, fields: RewardFields, at: Date): Promise<Result<Reward, NotFoundError | InfrastructureError>>
  setActive(id: RewardId, active: boolean, at: Date): Promise<Result<Reward, NotFoundError | InfrastructureError>>
  /** Sets the soft-delete marker. */
  softDelete(id: RewardId, at: Date): Promise<Result<void, NotFoundError | InfrastructureError>>
}
