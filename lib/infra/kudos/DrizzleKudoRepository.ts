import { randomUUID } from 'node:crypto'
import { and, asc, count, desc, eq, gte, inArray, isNull, lt, or, type SQL, sum } from 'drizzle-orm'
import { alias } from 'drizzle-orm/sqlite-core'
import { isKudoCategory, isReaction, REACTIONS, type Reaction } from '@/lib/core/kudos/domain/kudo'
import type { Kudo, KudoFeedItem, KudoPage, KudoPerson, PublicKudo, TopReceiver } from '@/lib/core/kudos/domain/types'
import type { KudoLimitCrossed, KudoLimits, KudoListQuery, KudoRepository, NewKudo } from '@/lib/core/kudos/ports/KudoRepository'
import type { Interval } from '@/lib/core/shared/calendar'
import { InfrastructureError } from '@/lib/core/shared/errors'
import { KudoId, UserId } from '@/lib/core/shared/ids'
import { err, ok, type Result } from '@/lib/core/shared/result'
import type { KudosDatabase } from '@/lib/infra/shared/db/connection'
import { kudos, reactions, users } from '@/lib/infra/shared/db/schema'

/** Thrown inside a mapping when a stored row breaks an invariant; caught and returned as Infrastructure. */
class CorruptRow extends Error {}

const brandUser = (raw: string): UserId => {
  const id = UserId(raw)
  if (!id.ok) throw new CorruptRow('A kudo row references a user without id')
  return id.value
}

const brandKudo = (raw: string): KudoId => {
  const id = KudoId(raw)
  if (!id.ok) throw new CorruptRow('A kudo row has no id')
  return id.value
}

const categoryOf = (raw: string) => {
  if (!isKudoCategory(raw)) throw new CorruptRow(`Kudo has an unknown category: ${raw}`)
  return raw
}

const activeKudo = isNull(kudos.deletedAt)
const within = (column: typeof kudos.createdAt, interval: Interval) => and(gte(column, interval.from), lt(column, interval.to))

const failure = (action: string, cause: unknown) => err(new InfrastructureError(`Could not ${action}`, cause))

export class DrizzleKudoRepository implements KudoRepository {
  constructor(
    private readonly db: KudosDatabase,
    private readonly newId: () => string = randomUUID,
  ) {}

  async insertWithinLimits(kudo: NewKudo, limits: KudoLimits): Promise<Result<Kudo, KudoLimitCrossed | InfrastructureError>> {
    try {
      // better-sqlite3 transactions are synchronous: no await in here. IMMEDIATE takes the
      // write lock before the reads, so two connections cannot both pass the checks.
      return this.db.transaction(
        (tx): Result<Kudo, KudoLimitCrossed> => {
          const today =
            tx
              .select({ n: count() })
              .from(kudos)
              .where(and(activeKudo, eq(kudos.senderId, kudo.senderId), eq(kudos.receiverId, kudo.receiverId), within(kudos.createdAt, limits.day)))
              .get()?.n ?? 0
          if (today >= limits.maxPerReceiverPerDay) return err({ _tag: 'LimitCrossed', limit: 'dailyPerReceiver' })

          const given = Number(
            tx
              .select({ total: sum(kudos.points) })
              .from(kudos)
              .where(and(activeKudo, eq(kudos.senderId, kudo.senderId), within(kudos.createdAt, limits.month)))
              .get()?.total ?? 0,
          )
          const remaining = Math.max(0, limits.monthlyAllowance - given)
          if (kudo.points > remaining) return err({ _tag: 'LimitCrossed', limit: 'monthlyAllowance', remaining })

          const id = this.newId()
          tx.insert(kudos)
            .values({
              id,
              senderId: kudo.senderId,
              receiverId: kudo.receiverId,
              points: kudo.points,
              message: kudo.message,
              category: kudo.category,
              createdAt: kudo.createdAt,
            })
            .run()
          return ok({ ...kudo, id: brandKudo(id) })
        },
        { behavior: 'immediate' },
      )
    } catch (cause) {
      return failure('save the kudo', cause)
    }
  }

  async givenPoints(senderId: UserId, month: Interval): Promise<Result<number, InfrastructureError>> {
    try {
      const row = this.db
        .select({ total: sum(kudos.points) })
        .from(kudos)
        .where(and(activeKudo, eq(kudos.senderId, senderId), within(kudos.createdAt, month)))
        .get()
      return ok(Number(row?.total ?? 0))
    } catch (cause) {
      return failure('sum the points given', cause)
    }
  }

  async list(query: KudoListQuery): Promise<Result<KudoPage, InfrastructureError>> {
    try {
      const conditions: SQL[] = []
      if (query.receiverId) conditions.push(eq(kudos.receiverId, query.receiverId))
      if (query.senderId) conditions.push(eq(kudos.senderId, query.senderId))
      if (query.category) conditions.push(eq(kudos.category, query.category))
      if (query.before) {
        const { createdAt, id } = query.before
        const older = or(lt(kudos.createdAt, createdAt), and(eq(kudos.createdAt, createdAt), lt(kudos.id, id)))
        if (older) conditions.push(older)
      }
      return ok(this.feed(conditions, query.limit, query.viewerId))
    } catch (cause) {
      return failure('list kudos', cause)
    }
  }

  async latest(): Promise<Result<PublicKudo | null, InfrastructureError>> {
    try {
      const newest = this.feed([], 1, null).items[0]
      if (!newest) return ok(null)
      const { id, sender, receiver, points, message, category, createdAt, reactions: counts } = newest
      return ok({ id, sender, receiver, points, message, category, createdAt, reactions: counts })
    } catch (cause) {
      return failure('read the latest kudo', cause)
    }
  }

  async topReceivers(month: Interval, limit: number): Promise<Result<readonly TopReceiver[], InfrastructureError>> {
    try {
      const total = sum(kudos.points)
      const rows = this.db
        .select({ id: users.id, name: users.name, avatarUrl: users.avatarUrl, points: total })
        .from(kudos)
        .innerJoin(users, eq(kudos.receiverId, users.id))
        .where(and(activeKudo, isNull(users.deletedAt), within(kudos.createdAt, month)))
        .groupBy(users.id)
        .orderBy(desc(total), asc(users.name), asc(users.id))
        .limit(limit)
        .all()
      return ok(rows.map((row) => ({ person: { id: brandUser(row.id), name: row.name, avatarUrl: row.avatarUrl }, points: Number(row.points ?? 0) })))
    } catch (cause) {
      return failure('rank the receivers', cause)
    }
  }

  /** Newest first, with reaction counts, and the viewer's own reactions when there is a viewer. Throws on failure. */
  private feed(conditions: readonly SQL[], limit: number, viewerId: UserId | null): KudoPage {
    const sender = alias(users, 'sender')
    const receiver = alias(users, 'receiver')

    const rows = this.db
      .select({
        id: kudos.id,
        points: kudos.points,
        message: kudos.message,
        category: kudos.category,
        createdAt: kudos.createdAt,
        senderId: sender.id,
        senderName: sender.name,
        senderAvatar: sender.avatarUrl,
        receiverId: receiver.id,
        receiverName: receiver.name,
        receiverAvatar: receiver.avatarUrl,
      })
      .from(kudos)
      .innerJoin(sender, eq(kudos.senderId, sender.id))
      .innerJoin(receiver, eq(kudos.receiverId, receiver.id))
      .where(and(activeKudo, ...conditions))
      .orderBy(desc(kudos.createdAt), desc(kudos.id))
      .limit(limit + 1)
      .all()

    const page = rows.slice(0, limit)
    const ids = page.map((row) => row.id)
    const counts = new Map<string, Record<Reaction, number>>()
    const mine = new Map<string, Reaction[]>()
    if (ids.length > 0) {
      const activeReaction = and(isNull(reactions.deletedAt), inArray(reactions.kudoId, ids))
      for (const r of this.db
        .select({ kudoId: reactions.kudoId, reaction: reactions.reaction, n: count() })
        .from(reactions)
        .where(activeReaction)
        .groupBy(reactions.kudoId, reactions.reaction)
        .all()) {
        if (!isReaction(r.reaction)) continue
        const entry = counts.get(r.kudoId) ?? emptyCounts()
        entry[r.reaction] = r.n
        counts.set(r.kudoId, entry)
      }
      if (viewerId !== null) {
        for (const r of this.db
          .select({ kudoId: reactions.kudoId, reaction: reactions.reaction })
          .from(reactions)
          .where(and(activeReaction, eq(reactions.userId, viewerId)))
          .all()) {
          if (!isReaction(r.reaction)) continue
          mine.set(r.kudoId, [...(mine.get(r.kudoId) ?? []), r.reaction])
        }
      }
    }

    const person = (id: string, name: string, avatarUrl: string | null): KudoPerson => ({ id: brandUser(id), name, avatarUrl })
    const items: KudoFeedItem[] = page.map((row) => ({
      id: brandKudo(row.id),
      sender: person(row.senderId, row.senderName, row.senderAvatar),
      receiver: person(row.receiverId, row.receiverName, row.receiverAvatar),
      points: row.points,
      message: row.message,
      category: categoryOf(row.category),
      createdAt: row.createdAt,
      reactions: counts.get(row.id) ?? emptyCounts(),
      myReactions: REACTIONS.filter((reaction) => mine.get(row.id)?.includes(reaction)),
    }))
    const last = items.at(-1)
    return { items, nextCursor: rows.length > limit && last ? { createdAt: last.createdAt, id: last.id } : null }
  }
}

const emptyCounts = (): Record<Reaction, number> => ({ clap: 0, heart: 0, rocket: 0 })

