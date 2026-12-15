import { InfrastructureError } from '../../shared/errors'
import { RedemptionId, type UserId } from '../../shared/ids'
import { err, ok, type Result } from '../../shared/result'
import type { InMemoryRewardRepository } from '../../rewards/testing/InMemoryRewardRepository'
import type { PointsTotals } from '../domain/points'
import { type Redemption, RedemptionStatus } from '../domain/redemption'
import { canDecide, checkReservation, stockAfterRejection, stockAfterReserve } from '../domain/rules'
import type { PointsLedger } from '../ports/PointsLedger'
import type {
  DecideRefused,
  NewRedemption,
  RedemptionDecisionInput,
  RedemptionRepository,
  ReserveRefused,
} from '../ports/RedemptionRepository'

export interface StoredRedemption {
  redemption: Redemption
  decidedBy: UserId | null
}

/**
 * Fake RedemptionRepository and PointsLedger in memory. It applies the same
 * domain rules as the real adapter (single-threaded, so trivially atomic).
 * Received points are set per person with `received`.
 */
export class InMemoryRedemptionRepository implements RedemptionRepository, PointsLedger {
  readonly received = new Map<string, number>()
  readonly stored: StoredRedemption[] = []
  failWith: InfrastructureError | null = null
  private sequence = 0

  constructor(private readonly rewards: InMemoryRewardRepository) {}

  async totalsFor(userId: UserId): Promise<Result<PointsTotals, InfrastructureError>> {
    if (this.failWith) return err(this.failWith)
    return ok(this.totals(userId))
  }

  totals(userId: UserId): PointsTotals {
    const mine = this.stored.filter((s) => s.redemption.requester.id === userId).map((s) => s.redemption)
    const sumOf = (status: RedemptionStatus) => mine.filter((r) => r.status === status).reduce((total, r) => total + r.points, 0)
    return { received: this.received.get(userId) ?? 0, reserved: sumOf(RedemptionStatus.Pending), spent: sumOf(RedemptionStatus.Approved) }
  }

  async reserve(request: NewRedemption): Promise<Result<Redemption, ReserveRefused | InfrastructureError>> {
    if (this.failWith) return err(this.failWith)
    const stored = this.rewards.stored.get(request.rewardId)
    const snapshot = stored ? { ...stored.reward, deleted: stored.deletedAt !== null } : null
    const refusal = checkReservation(snapshot, this.totals(request.userId))
    if (refusal !== null || !stored) return err({ _tag: 'ReserveRefused', ...(refusal ?? { reason: 'rewardNotFound' }) })

    const id = RedemptionId(`red-${++this.sequence}`)
    if (!id.ok) throw new Error('bad id')
    const redemption: Redemption = {
      id: id.value,
      requester: { id: request.userId, name: `Person ${request.userId}` },
      reward: { id: stored.reward.id, name: stored.reward.name, type: stored.reward.type },
      points: stored.reward.cost,
      status: RedemptionStatus.Pending,
      adminNote: null,
      requestedAt: request.requestedAt,
      decidedAt: null,
    }
    this.stored.push({ redemption, decidedBy: null })
    stored.reward = { ...stored.reward, stock: stockAfterReserve(stored.reward.stock) }
    return ok(redemption)
  }

  async decide(input: RedemptionDecisionInput): Promise<Result<Redemption, DecideRefused | InfrastructureError>> {
    if (this.failWith) return err(this.failWith)
    const stored = this.stored.find((s) => s.redemption.id === input.id)
    if (!stored) return err({ _tag: 'DecideRefused', reason: 'notFound' })
    if (!canDecide(stored.redemption.status)) return err({ _tag: 'DecideRefused', reason: 'notPending' })

    stored.redemption = { ...stored.redemption, status: input.decision, adminNote: input.note, decidedAt: input.decidedAt }
    stored.decidedBy = input.decidedBy
    if (input.decision === RedemptionStatus.Rejected) {
      const reward = this.rewards.stored.get(stored.redemption.reward.id)
      if (reward) reward.reward = { ...reward.reward, stock: stockAfterRejection(reward.reward.stock) }
    }
    return ok(stored.redemption)
  }

  async listByUser(userId: UserId): Promise<Result<readonly Redemption[], InfrastructureError>> {
    if (this.failWith) return err(this.failWith)
    return ok(
      this.stored
        .map((s) => s.redemption)
        .filter((r) => r.requester.id === userId)
        .reverse(),
    )
  }

  async listPending(): Promise<Result<readonly Redemption[], InfrastructureError>> {
    if (this.failWith) return err(this.failWith)
    return ok(this.stored.map((s) => s.redemption).filter((r) => r.status === RedemptionStatus.Pending))
  }
}
