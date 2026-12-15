import { type ConflictError, InfrastructureError } from '../../shared/errors'
import type { Caller } from '../../shared/identity'
import type { RecapMonth, UserId } from '../../shared/ids'
import { err, ok, type Result } from '../../shared/result'
import type { Interval } from '../../shared/calendar'
import type { RecapPrompt } from '../domain/prompt'
import type { RecapKudo, RecapSummary, StoredRecap } from '../domain/recap'
import type { RecapDataSource } from '../ports/RecapDataSource'
import type { RecapAction, RecapPolicy } from '../ports/RecapPolicy'
import type { RecapRepository, WriterSlot } from '../ports/RecapRepository'
import type { RecapWriter, WrittenRecap } from '../ports/RecapWriter'

/** A policy that grants exactly the listed actions to everyone. */
export const recapPolicyAllowing = (...actions: RecapAction[]): RecapPolicy => ({
  can: (_caller: Caller, action: RecapAction) => actions.includes(action),
})
export const allowAllRecaps = recapPolicyAllowing('view', 'generate', 'regenerate')

/** Kudos kept in memory; kudosIn returns the ones inside the interval and records each call. */
export class InMemoryRecapDataSource implements RecapDataSource {
  readonly calls: Interval[] = []
  failing = false

  constructor(public kudos: RecapKudo[] = []) {}

  async kudosIn(month: Interval): Promise<Result<readonly RecapKudo[], InfrastructureError>> {
    this.calls.push(month)
    if (this.failing) return err(new InfrastructureError('kudos unavailable'))
    return ok(this.kudos.filter((k) => k.createdAt >= month.from && k.createdAt < month.to))
  }
}

/** Summaries and writer slots in memory, with the same claim rule as the real adapter. */
export class InMemoryRecapRepository implements RecapRepository {
  readonly recaps = new Map<string, StoredRecap & { generatedBy: UserId }>()
  readonly lastAttempt = new Map<string, Date>()
  failingFind = false
  failingClaim = false

  async find(month: RecapMonth): Promise<Result<StoredRecap | null, InfrastructureError>> {
    if (this.failingFind) return err(new InfrastructureError('recaps unavailable'))
    const stored = this.recaps.get(month)
    return ok(stored ? { month: stored.month, summary: stored.summary, generatedAt: stored.generatedAt } : null)
  }

  async save(month: RecapMonth, summary: RecapSummary, generatedBy: UserId, at: Date): Promise<Result<StoredRecap, InfrastructureError>> {
    this.recaps.set(month, { month, summary, generatedAt: at, generatedBy })
    return ok({ month, summary, generatedAt: at })
  }

  async claimWriterSlot(month: RecapMonth, at: Date, blockedAfter: Date): Promise<Result<WriterSlot, InfrastructureError>> {
    if (this.failingClaim) return err(new InfrastructureError('slots unavailable'))
    const last = this.lastAttempt.get(month)
    if (last && last > blockedAfter) return ok({ granted: false, lastAttemptAt: last })
    this.lastAttempt.set(month, at)
    return ok({ granted: true })
  }
}

/** A writer that records every prompt and answers what the test set. */
export class FakeRecapWriter implements RecapWriter {
  readonly prompts: RecapPrompt[] = []
  answer: Result<WrittenRecap, ConflictError | InfrastructureError> = ok({ highlights: ['A month of teamwork.'], quotes: [] })

  constructor(readonly configured = true) {}

  async write(prompt: RecapPrompt): Promise<Result<WrittenRecap, ConflictError | InfrastructureError>> {
    this.prompts.push(prompt)
    return this.answer
  }
}
