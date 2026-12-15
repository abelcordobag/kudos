import { randomUUID } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import type { RecapSummary, StoredRecap } from '@/lib/core/recap/domain/recap'
import type { RecapRepository, WriterSlot } from '@/lib/core/recap/ports/RecapRepository'
import { InfrastructureError } from '@/lib/core/shared/errors'
import type { RecapMonth, UserId } from '@/lib/core/shared/ids'
import { err, ok, type Result } from '@/lib/core/shared/result'
import type { KudosDatabase } from '@/lib/infra/shared/db/connection'
import { recapAttempts, recaps } from '@/lib/infra/shared/db/schema'

/** The JSON stored in recaps.summary. */
const storedSummary = z.object({
  highlights: z.array(z.string()),
  quotes: z.array(z.object({ text: z.string(), from: z.string(), to: z.string() })),
})

const failure = (action: string, cause: unknown) => err(new InfrastructureError(`Could not ${action}`, cause))

/** Cached summaries and the writer cooldown on SQLite. Neither table is touched by the demo reset. */
export class DrizzleRecapRepository implements RecapRepository {
  constructor(
    private readonly db: KudosDatabase,
    private readonly newId: () => string = randomUUID,
  ) {}

  async find(month: RecapMonth): Promise<Result<StoredRecap | null, InfrastructureError>> {
    try {
      const row = this.db.select().from(recaps).where(eq(recaps.month, month)).get()
      if (!row) return ok(null)
      const summary = storedSummary.safeParse(JSON.parse(row.summary))
      if (!summary.success) return err(new InfrastructureError('The stored summary is not readable'))
      return ok({ month, summary: summary.data, generatedAt: row.generatedAt })
    } catch (cause) {
      return failure('read the recap', cause)
    }
  }

  async save(month: RecapMonth, summary: RecapSummary, generatedBy: UserId, at: Date): Promise<Result<StoredRecap, InfrastructureError>> {
    try {
      const json = JSON.stringify({ highlights: summary.highlights, quotes: summary.quotes.map(({ text, from, to }) => ({ text, from, to })) })
      this.db
        .insert(recaps)
        .values({ id: this.newId(), month, summary: json, generatedAt: at, generatedBy })
        .onConflictDoUpdate({ target: recaps.month, set: { summary: json, generatedAt: at, generatedBy } })
        .run()
      return ok({ month, summary, generatedAt: at })
    } catch (cause) {
      return failure('save the recap', cause)
    }
  }

  async claimWriterSlot(month: RecapMonth, at: Date, blockedAfter: Date): Promise<Result<WriterSlot, InfrastructureError>> {
    try {
      // Synchronous IMMEDIATE transaction: check and record under the write lock, no await inside.
      return ok(
        this.db.transaction(
          (tx): WriterSlot => {
            const last = tx.select({ at: recapAttempts.attemptedAt }).from(recapAttempts).where(eq(recapAttempts.month, month)).get()
            if (last && last.at.getTime() > blockedAfter.getTime()) return { granted: false, lastAttemptAt: last.at }
            tx.insert(recapAttempts).values({ month, attemptedAt: at }).onConflictDoUpdate({ target: recapAttempts.month, set: { attemptedAt: at } }).run()
            return { granted: true }
          },
          { behavior: 'immediate' },
        ),
      )
    } catch (cause) {
      return failure('reserve the recap writer', cause)
    }
  }
}
