import { and, asc, count, eq, gte, inArray, isNull, lt } from 'drizzle-orm'
import { alias } from 'drizzle-orm/sqlite-core'
import { isKudoCategory, type KudoCategory } from '@/lib/core/kudos/domain/kudo'
import type { RecapKudo } from '@/lib/core/recap/domain/recap'
import type { RecapDataSource } from '@/lib/core/recap/ports/RecapDataSource'
import type { Interval } from '@/lib/core/shared/calendar'
import { InfrastructureError } from '@/lib/core/shared/errors'
import { UserId } from '@/lib/core/shared/ids'
import { err, ok, type Result } from '@/lib/core/shared/result'
import type { KudosDatabase } from '@/lib/infra/shared/db/connection'
import { kudos, reactions, users } from '@/lib/infra/shared/db/schema'

const brandUser = (raw: string): UserId => {
  const id = UserId(raw)
  if (!id.ok) throw new Error('Stored user id is empty')
  return id.value
}

/** The schema's CHECK constraint makes anything else impossible; a failure here means a corrupt row. */
const categoryOf = (raw: string): KudoCategory => {
  if (!isKudoCategory(raw)) throw new Error(`Kudo has an unknown category: ${raw}`)
  return raw
}

/**
 * The recap's read of a month on SQLite: active kudos between active people,
 * oldest first, each with its count of active reactions.
 */
export class DrizzleRecapDataSource implements RecapDataSource {
  constructor(private readonly db: KudosDatabase) {}

  async kudosIn(month: Interval): Promise<Result<readonly RecapKudo[], InfrastructureError>> {
    try {
      const sender = alias(users, 'sender')
      const receiver = alias(users, 'receiver')
      const rows = this.db
        .select({
          id: kudos.id,
          points: kudos.points,
          category: kudos.category,
          message: kudos.message,
          createdAt: kudos.createdAt,
          senderId: sender.id,
          senderName: sender.name,
          receiverId: receiver.id,
          receiverName: receiver.name,
        })
        .from(kudos)
        .innerJoin(sender, eq(kudos.senderId, sender.id))
        .innerJoin(receiver, eq(kudos.receiverId, receiver.id))
        .where(and(isNull(kudos.deletedAt), isNull(sender.deletedAt), isNull(receiver.deletedAt), gte(kudos.createdAt, month.from), lt(kudos.createdAt, month.to)))
        .orderBy(asc(kudos.createdAt), asc(kudos.id))
        .all()

      const ids = rows.map((row) => row.id)
      const counts = new Map<string, number>()
      if (ids.length > 0) {
        const total = count()
        for (const row of this.db
          .select({ kudoId: reactions.kudoId, total })
          .from(reactions)
          .where(and(isNull(reactions.deletedAt), inArray(reactions.kudoId, ids)))
          .groupBy(reactions.kudoId)
          .all()) {
          counts.set(row.kudoId, Number(row.total))
        }
      }

      return ok(
        rows.map((row) => ({
          id: row.id,
          sender: { id: brandUser(row.senderId), name: row.senderName },
          receiver: { id: brandUser(row.receiverId), name: row.receiverName },
          points: row.points,
          category: categoryOf(row.category),
          message: row.message,
          createdAt: row.createdAt,
          reactions: counts.get(row.id) ?? 0,
        })),
      )
    } catch (cause) {
      return err(new InfrastructureError('Could not read the kudos of the month', cause))
    }
  }
}
