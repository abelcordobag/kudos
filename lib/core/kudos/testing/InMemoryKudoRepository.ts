import type { Interval } from '../../shared/calendar'
import { KudoId, type UserId } from '../../shared/ids'
import type { InfrastructureError } from '../../shared/errors'
import { err, ok, type Result } from '../../shared/result'
import type { Kudo, KudoFeedItem, PublicKudo, TopReceiver } from '../domain/types'
import type { KudoLimitCrossed, KudoLimits, KudoListQuery, KudoRepository, NewKudo } from '../ports/KudoRepository'

const inside = (at: Date, interval: Interval) => at >= interval.from && at < interval.to

/**
 * Fake KudoRepository with the same contract as the Drizzle adapter: limits
 * are checked against the stored kudos before inserting.
 */
export class InMemoryKudoRepository implements KudoRepository {
  readonly kudos: Kudo[] = []
  private sequence = 0

  async insertWithinLimits(kudo: NewKudo, limits: KudoLimits): Promise<Result<Kudo, KudoLimitCrossed | InfrastructureError>> {
    const today = this.kudos.filter(
      (k) => k.senderId === kudo.senderId && k.receiverId === kudo.receiverId && inside(k.createdAt, limits.day),
    ).length
    if (today >= limits.maxPerReceiverPerDay) return err({ _tag: 'LimitCrossed' as const, limit: 'dailyPerReceiver' as const })

    const given = this.sum((k) => k.senderId === kudo.senderId && inside(k.createdAt, limits.month))
    const remaining = Math.max(0, limits.monthlyAllowance - given)
    if (kudo.points > remaining) return err({ _tag: 'LimitCrossed' as const, limit: 'monthlyAllowance' as const, remaining })

    const id = KudoId(`k-${++this.sequence}`)
    if (!id.ok) throw new Error('unreachable')
    const stored: Kudo = { ...kudo, id: id.value }
    this.kudos.push(stored)
    return ok(stored)
  }

  async givenPoints(senderId: UserId, month: Interval) {
    return ok(this.sum((k) => k.senderId === senderId && inside(k.createdAt, month)))
  }

  /** Points received by `receiverId`, all time: they never expire. */
  receivedPoints(receiverId: UserId): number {
    return this.sum((k) => k.receiverId === receiverId)
  }

  readonly listCalls: KudoListQuery[] = []
  async list(query: KudoListQuery) {
    this.listCalls.push(query)
    return ok({ items: [] as KudoFeedItem[], nextCursor: null })
  }

  /** What `latest()` answers; set it in a test. */
  latestKudo: PublicKudo | null = null
  async latest(): Promise<Result<PublicKudo | null, InfrastructureError>> {
    return ok(this.latestKudo)
  }

  /** What `topReceivers()` answers (cut to `limit`); the calls are recorded. */
  ranking: readonly TopReceiver[] = []
  readonly topReceiversCalls: { month: Interval; limit: number }[] = []
  async topReceivers(month: Interval, limit: number): Promise<Result<readonly TopReceiver[], InfrastructureError>> {
    this.topReceiversCalls.push({ month, limit })
    return ok(this.ranking.slice(0, limit))
  }

  private sum(where: (k: Kudo) => boolean): number {
    return this.kudos.filter(where).reduce((total, k) => total + k.points, 0)
  }
}
