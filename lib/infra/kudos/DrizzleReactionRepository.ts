import { randomUUID } from 'node:crypto'
import { and, eq, isNull } from 'drizzle-orm'
import type { Reaction } from '@/lib/core/kudos/domain/kudo'
import type { ReactionRepository, ReactionToggled } from '@/lib/core/kudos/ports/ReactionRepository'
import { InfrastructureError, NotFoundError } from '@/lib/core/shared/errors'
import type { KudoId, UserId } from '@/lib/core/shared/ids'
import { err, ok, type Result } from '@/lib/core/shared/result'
import type { KudosDatabase } from '@/lib/infra/shared/db/connection'
import { kudos, reactions } from '@/lib/infra/shared/db/schema'

export class DrizzleReactionRepository implements ReactionRepository {
  constructor(
    private readonly db: KudosDatabase,
    private readonly newId: () => string = randomUUID,
  ) {}

  async toggle(kudoId: KudoId, userId: UserId, reaction: Reaction, at: Date): Promise<Result<ReactionToggled, NotFoundError | InfrastructureError>> {
    try {
      // Synchronous transaction: no await inside.
      return this.db.transaction(
        (tx): Result<ReactionToggled, NotFoundError> => {
          const kudo = tx
            .select({ id: kudos.id })
            .from(kudos)
            .where(and(eq(kudos.id, kudoId), isNull(kudos.deletedAt)))
            .get()
          if (!kudo) return err(new NotFoundError('Kudo not found'))

          const existing = tx
            .select({ id: reactions.id })
            .from(reactions)
            .where(and(eq(reactions.kudoId, kudoId), eq(reactions.userId, userId), eq(reactions.reaction, reaction), isNull(reactions.deletedAt)))
            .get()
          if (existing) {
            // Removing a reaction is a soft delete.
            tx.update(reactions).set({ deletedAt: at }).where(eq(reactions.id, existing.id)).run()
            return ok({ active: false })
          }

          tx.insert(reactions).values({ id: this.newId(), kudoId, userId, reaction, createdAt: at }).run()
          return ok({ active: true })
        },
        { behavior: 'immediate' },
      )
    } catch (cause) {
      return err(new InfrastructureError('Could not save the reaction', cause))
    }
  }
}
