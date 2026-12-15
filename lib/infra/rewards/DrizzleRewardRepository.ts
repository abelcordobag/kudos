import { randomUUID } from 'node:crypto'
import { and, asc, eq, isNull, type SQL } from 'drizzle-orm'
import { type CatalogReward, isRewardType, type Reward, type RewardFields } from '@/lib/core/rewards/domain/reward'
import type { RewardRepository } from '@/lib/core/rewards/ports/RewardRepository'
import { InfrastructureError, NotFoundError } from '@/lib/core/shared/errors'
import { RewardId } from '@/lib/core/shared/ids'
import { err, ok, type Result } from '@/lib/core/shared/result'
import type { KudosDatabase } from '@/lib/infra/shared/db/connection'
import { rewards } from '@/lib/infra/shared/db/schema'

/** Thrown inside a mapping when a stored row breaks an invariant; caught and returned as Infrastructure. */
class CorruptRow extends Error {}

type RewardRow = typeof rewards.$inferSelect

const toReward = (row: RewardRow): Reward => {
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
    active: row.active,
  }
}

const toCatalogReward = (row: RewardRow): CatalogReward => {
  const { id, name, description, cost, type, stock, label } = toReward(row)
  return { id, name, description, cost, type, stock, label }
}

const notDeleted = isNull(rewards.deletedAt)
const byCost = [asc(rewards.cost), asc(rewards.name), asc(rewards.id)]
const notFound = () => err(new NotFoundError('That reward does not exist'))
const failure = (action: string, cause: unknown) => err(new InfrastructureError(`Could not ${action}`, cause))

/** Rewards on SQLite. Writes copy only the whitelisted RewardFields; delete sets deleted_at. */
export class DrizzleRewardRepository implements RewardRepository {
  constructor(
    private readonly db: KudosDatabase,
    private readonly newId: () => string = randomUUID,
  ) {}

  async listActive(): Promise<Result<readonly CatalogReward[], InfrastructureError>> {
    try {
      return ok(this.rows(and(notDeleted, eq(rewards.active, true))).map(toCatalogReward))
    } catch (cause) {
      return failure('list the rewards', cause)
    }
  }

  async listAll(): Promise<Result<readonly Reward[], InfrastructureError>> {
    try {
      return ok(this.rows(notDeleted).map(toReward))
    } catch (cause) {
      return failure('list the rewards', cause)
    }
  }

  async create(fields: RewardFields, label: string | null, at: Date): Promise<Result<Reward, InfrastructureError>> {
    try {
      const row = this.db
        .insert(rewards)
        .values({ id: this.newId(), ...pick(fields), label, createdAt: at, updatedAt: at })
        .returning()
        .get()
      return ok(toReward(row))
    } catch (cause) {
      return failure('save the reward', cause)
    }
  }

  async update(id: RewardId, fields: RewardFields, at: Date): Promise<Result<Reward, NotFoundError | InfrastructureError>> {
    return this.change(id, { ...pick(fields), updatedAt: at }, 'update the reward')
  }

  async setActive(id: RewardId, active: boolean, at: Date): Promise<Result<Reward, NotFoundError | InfrastructureError>> {
    return this.change(id, { active, updatedAt: at }, 'update the reward')
  }

  async softDelete(id: RewardId, at: Date): Promise<Result<void, NotFoundError | InfrastructureError>> {
    const changed = await this.change(id, { deletedAt: at, updatedAt: at }, 'delete the reward')
    return changed.ok ? ok(undefined) : changed
  }

  private async change(id: RewardId, set: Partial<RewardRow>, action: string): Promise<Result<Reward, NotFoundError | InfrastructureError>> {
    try {
      const row = this.db
        .update(rewards)
        .set(set)
        .where(and(eq(rewards.id, id), notDeleted))
        .returning()
        .get()
      return row ? ok(toReward(row)) : notFound()
    } catch (cause) {
      return failure(action, cause)
    }
  }

  private rows(where: SQL | undefined): RewardRow[] {
    return this.db
      .select()
      .from(rewards)
      .where(where)
      .orderBy(...byCost)
      .all()
  }
}

/** Exactly the editable columns: never an id, label or timestamp from the caller. */
const pick = (fields: RewardFields) => ({
  name: fields.name,
  description: fields.description,
  cost: fields.cost,
  type: fields.type,
  stock: fields.stock,
  active: fields.active,
})
