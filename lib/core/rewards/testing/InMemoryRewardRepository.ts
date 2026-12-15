import { InfrastructureError, NotFoundError } from '../../shared/errors'
import { RewardId } from '../../shared/ids'
import { err, ok, type Result } from '../../shared/result'
import type { CatalogReward, Reward, RewardFields } from '../domain/reward'
import type { RewardRepository } from '../ports/RewardRepository'

export interface StoredReward {
  reward: Reward
  deletedAt: Date | null
  updatedAt: Date | null
}

/** Brands a test reward id; fails the test on an empty value. */
export const testRewardId = (raw: string): RewardId => {
  const id = RewardId(raw)
  if (!id.ok) throw new Error(`bad test id: ${raw}`)
  return id.value
}

export const aReward = (overrides: Partial<Reward> = {}): Reward => ({
  id: testRewardId('r-mug'),
  name: 'Insulated mug',
  description: 'Keeps coffee hot',
  cost: 80,
  type: 'merch',
  stock: null,
  label: null,
  active: true,
  ...overrides,
})

/** Fake RewardRepository over a map. `failWith` makes every call fail with an Infrastructure error. */
export class InMemoryRewardRepository implements RewardRepository {
  readonly stored = new Map<string, StoredReward>()
  failWith: InfrastructureError | null = null
  private sequence = 0

  constructor(rewards: readonly Reward[] = []) {
    for (const reward of rewards) this.stored.set(reward.id, { reward, deletedAt: null, updatedAt: null })
  }

  private live(): Reward[] {
    return [...this.stored.values()].filter((s) => s.deletedAt === null).map((s) => s.reward)
  }

  async listActive(): Promise<Result<readonly CatalogReward[], InfrastructureError>> {
    if (this.failWith) return err(this.failWith)
    return ok(this.live().filter((r) => r.active).map(({ id, name, description, cost, type, stock, label }) => ({ id, name, description, cost, type, stock, label })))
  }

  async listAll(): Promise<Result<readonly Reward[], InfrastructureError>> {
    if (this.failWith) return err(this.failWith)
    return ok(this.live())
  }

  async create(fields: RewardFields, label: string | null, at: Date): Promise<Result<Reward, InfrastructureError>> {
    if (this.failWith) return err(this.failWith)
    const reward: Reward = { ...fields, id: testRewardId(`r-new-${++this.sequence}`), label }
    this.stored.set(reward.id, { reward, deletedAt: null, updatedAt: at })
    return ok(reward)
  }

  async update(id: RewardId, fields: RewardFields, at: Date): Promise<Result<Reward, NotFoundError | InfrastructureError>> {
    return this.change(id, at, (r) => ({ ...r, ...fields }))
  }

  async setActive(id: RewardId, active: boolean, at: Date): Promise<Result<Reward, NotFoundError | InfrastructureError>> {
    return this.change(id, at, (r) => ({ ...r, active }))
  }

  async softDelete(id: RewardId, at: Date): Promise<Result<void, NotFoundError | InfrastructureError>> {
    const changed = await this.change(id, at, (r) => r)
    if (!changed.ok) return changed
    const stored = this.stored.get(id)
    if (stored) stored.deletedAt = at
    return ok(undefined)
  }

  private async change(id: RewardId, at: Date, apply: (r: Reward) => Reward): Promise<Result<Reward, NotFoundError | InfrastructureError>> {
    if (this.failWith) return err(this.failWith)
    const stored = this.stored.get(id)
    if (!stored || stored.deletedAt !== null) return err(new NotFoundError('That reward does not exist'))
    stored.reward = apply(stored.reward)
    stored.updatedAt = at
    return ok(stored.reward)
  }
}
