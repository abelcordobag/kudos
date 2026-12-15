import { and, asc, eq, isNull } from 'drizzle-orm'
import { type CatalogReward, isRewardType } from '@/lib/core/rewards/domain/reward'
import type { RewardRepository } from '@/lib/core/rewards/ports/RewardRepository'
import { InfrastructureError } from '@/lib/core/shared/errors'
import { RewardId } from '@/lib/core/shared/ids'
import { err, ok, type Result } from '@/lib/core/shared/result'
import type { KudosDatabase } from '@/lib/infra/shared/db/connection'
import { rewards } from '@/lib/infra/shared/db/schema'

/** Thrown inside a mapping when a stored row breaks an invariant; caught and returned as Infrastructure. */
class CorruptRow extends Error {}

export class DrizzleRewardRepository implements RewardRepository {
  constructor(private readonly db: KudosDatabase) {}

  async listActive(): Promise<Result<readonly CatalogReward[], InfrastructureError>> {
    try {
      const rows = this.db
        .select()
        .from(rewards)
        .where(and(isNull(rewards.deletedAt), eq(rewards.active, true)))
        .orderBy(asc(rewards.cost), asc(rewards.name), asc(rewards.id))
        .all()
      return ok(
        rows.map((row): CatalogReward => {
          const id = RewardId(row.id)
          if (!id.ok) throw new CorruptRow('A reward row has no id')
          if (!isRewardType(row.type)) throw new CorruptRow(`Reward has an unknown type: ${row.type}`)
          return {
            id: id.value,
            name: row.name,
            description: row.description,
            cost: row.cost,
            type: row.type,
            stock: row.stock,
            label: row.label,
          }
        }),
      )
    } catch (cause) {
      return err(new InfrastructureError('Could not list the rewards', cause))
    }
  }
}
