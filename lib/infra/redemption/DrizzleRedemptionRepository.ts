import { randomUUID } from 'node:crypto'
import { and, asc, desc, eq, type SQL } from 'drizzle-orm'
import { isRedemptionStatus, type Redemption, RedemptionStatus } from '@/lib/core/redemption/domain/redemption'
import { canDecide, checkReservation, stockAfterRejection, stockAfterReserve } from '@/lib/core/redemption/domain/rules'
import type {
  DecideRefused,
  NewRedemption,
  RedemptionDecisionInput,
  RedemptionRepository,
  ReserveRefused,
} from '@/lib/core/redemption/ports/RedemptionRepository'
import { isRewardType } from '@/lib/core/rewards/domain/reward'
import { InfrastructureError } from '@/lib/core/shared/errors'
import { RedemptionId, RewardId, UserId } from '@/lib/core/shared/ids'
import { err, ok, type Result } from '@/lib/core/shared/result'
import type { KudosDatabase } from '@/lib/infra/shared/db/connection'
import { redemptions, rewards, users } from '@/lib/infra/shared/db/schema'
import { type PointsReader, sumPointsTotals } from './pointsTotals'

/** Thrown inside a mapping when a stored row breaks an invariant; caught and returned as Infrastructure. */
class CorruptRow extends Error {}

const branded = <T>(result: { ok: true; value: T } | { ok: false }, what: string): T => {
  if (!result.ok) throw new CorruptRow(`A redemption row has no ${what}`)
  return result.value
}

const failure = (action: string, cause: unknown) => err(new InfrastructureError(`Could not ${action}`, cause))

/**
 * Redemption requests on SQLite. reserve and decide each run in one
 * synchronous IMMEDIATE transaction: the write lock is taken before the reads,
 * so the domain rule (checkReservation, canDecide) and the write see the same
 * data and two requests cannot both spend the same points. No await inside a
 * transaction: better-sqlite3 transactions are synchronous.
 */
export class DrizzleRedemptionRepository implements RedemptionRepository {
  constructor(
    private readonly db: KudosDatabase,
    private readonly newId: () => string = randomUUID,
  ) {}

  async reserve(request: NewRedemption): Promise<Result<Redemption, ReserveRefused | InfrastructureError>> {
    try {
      return this.db.transaction(
        (tx): Result<Redemption, ReserveRefused> => {
          const reward = tx.select().from(rewards).where(eq(rewards.id, request.rewardId)).get()
          const refusal = checkReservation(
            reward ? { cost: reward.cost, active: reward.active, deleted: reward.deletedAt !== null, stock: reward.stock } : null,
            sumPointsTotals(tx, request.userId),
          )
          if (refusal !== null || !reward) return err({ _tag: 'ReserveRefused', ...(refusal ?? { reason: 'rewardNotFound' }) })

          const id = this.newId()
          tx.insert(redemptions)
            .values({ id, userId: request.userId, rewardId: reward.id, points: reward.cost, status: RedemptionStatus.Pending, requestedAt: request.requestedAt })
            .run()
          if (reward.stock !== null) {
            tx.update(rewards).set({ stock: stockAfterReserve(reward.stock), updatedAt: request.requestedAt }).where(eq(rewards.id, reward.id)).run()
          }
          return ok(this.one(tx, id))
        },
        { behavior: 'immediate' },
      )
    } catch (cause) {
      return failure('reserve the reward', cause)
    }
  }

  async decide(input: RedemptionDecisionInput): Promise<Result<Redemption, DecideRefused | InfrastructureError>> {
    try {
      return this.db.transaction(
        (tx): Result<Redemption, DecideRefused> => {
          const row = tx.select().from(redemptions).where(eq(redemptions.id, input.id)).get()
          if (!row) return err({ _tag: 'DecideRefused', reason: 'notFound' })
          if (!isRedemptionStatus(row.status)) throw new CorruptRow(`Redemption has an unknown status: ${row.status}`)
          if (!canDecide(row.status)) return err({ _tag: 'DecideRefused', reason: 'notPending' })

          tx.update(redemptions)
            .set({ status: input.decision, adminNote: input.note, decidedBy: input.decidedBy, decidedAt: input.decidedAt })
            .where(and(eq(redemptions.id, row.id), eq(redemptions.status, RedemptionStatus.Pending)))
            .run()
          if (input.decision === RedemptionStatus.Rejected) {
            const reward = tx.select({ stock: rewards.stock }).from(rewards).where(eq(rewards.id, row.rewardId)).get()
            if (reward && reward.stock !== null) {
              tx.update(rewards).set({ stock: stockAfterRejection(reward.stock), updatedAt: input.decidedAt }).where(eq(rewards.id, row.rewardId)).run()
            }
          }
          return ok(this.one(tx, row.id))
        },
        { behavior: 'immediate' },
      )
    } catch (cause) {
      return failure('decide the request', cause)
    }
  }

  async listByUser(userId: UserId): Promise<Result<readonly Redemption[], InfrastructureError>> {
    try {
      return ok(this.select(this.db, eq(redemptions.userId, userId), [desc(redemptions.requestedAt), desc(redemptions.id)]))
    } catch (cause) {
      return failure('list the requests', cause)
    }
  }

  async listPending(): Promise<Result<readonly Redemption[], InfrastructureError>> {
    try {
      return ok(this.select(this.db, eq(redemptions.status, RedemptionStatus.Pending), [asc(redemptions.requestedAt), asc(redemptions.id)]))
    } catch (cause) {
      return failure('list the pending requests', cause)
    }
  }

  private one(db: PointsReader, id: string): Redemption {
    const [row] = this.select(db, eq(redemptions.id, id), [])
    if (!row) throw new CorruptRow('A redemption just written cannot be read back')
    return row
  }

  /** Requests with their requester and reward. Deleted rewards and users are joined on purpose: a request always loads. */
  private select(db: PointsReader, where: SQL, order: SQL[]): Redemption[] {
    return db
      .select({
        id: redemptions.id,
        userId: redemptions.userId,
        userName: users.name,
        rewardId: rewards.id,
        rewardName: rewards.name,
        rewardType: rewards.type,
        points: redemptions.points,
        status: redemptions.status,
        adminNote: redemptions.adminNote,
        requestedAt: redemptions.requestedAt,
        decidedAt: redemptions.decidedAt,
      })
      .from(redemptions)
      .innerJoin(users, eq(users.id, redemptions.userId))
      .innerJoin(rewards, eq(rewards.id, redemptions.rewardId))
      .where(where)
      .orderBy(...order)
      .all()
      .map((row): Redemption => {
        if (!isRedemptionStatus(row.status)) throw new CorruptRow(`Redemption has an unknown status: ${row.status}`)
        if (!isRewardType(row.rewardType)) throw new CorruptRow(`Reward has an unknown type: ${row.rewardType}`)
        return {
          id: branded(RedemptionId(row.id), 'id'),
          requester: { id: branded(UserId(row.userId), 'user'), name: row.userName },
          reward: { id: branded(RewardId(row.rewardId), 'reward'), name: row.rewardName, type: row.rewardType },
          points: row.points,
          status: row.status,
          adminNote: row.adminNote,
          requestedAt: row.requestedAt,
          decidedAt: row.decidedAt,
        }
      })
  }
}
