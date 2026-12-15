import { AuditAction, type AuditLog, outcomeOf } from '../../shared/audit'
import type { Clock } from '../../shared/clock'
import type { AppConfig } from '../../shared/config'
import { type InfrastructureError, UnauthorizedError, ValidationError } from '../../shared/errors'
import type { IdentityProvider } from '../../shared/identity'
import type { RecapMonth } from '../../shared/ids'
import { err, ok, type Result } from '../../shared/result'
import {
  type RecapQuote,
  type RecapStats,
  computeStats,
  currentSummary,
  intervalOf,
  monthContaining,
  monthLabel,
  nextMonthKey,
  previousMonthKey,
} from '../domain/recap'
import type { RecapDataSource } from '../ports/RecapDataSource'
import type { RecapPolicy } from '../ports/RecapPolicy'
import type { RecapRepository } from '../ports/RecapRepository'
import type { RecapWriter } from '../ports/RecapWriter'
import { writeSummary } from './writeSummary'

export type SummaryState =
  | { readonly state: 'ready'; readonly highlights: readonly string[]; readonly quotes: readonly RecapQuote[]; readonly generatedAt: Date }
  /** No kudos in the month: nothing to summarize, and no writer call. */
  | { readonly state: 'emptyMonth' }
  /** No cached summary and no writer configured (or the caller may not start one). */
  | { readonly state: 'notGenerated' }
  /** The writer failed, or was called less than the cooldown ago (retryAt). */
  | { readonly state: 'unavailable'; readonly retryAt: Date | null }

export interface RecapView {
  readonly month: RecapMonth
  readonly label: string
  readonly isCurrentMonth: boolean
  readonly previousMonth: string
  /** Null for the current month: the future has no recap. */
  readonly nextMonth: string | null
  /** Always computed live from the kudos, cached summary or not. */
  readonly stats: RecapStats
  readonly summary: SummaryState
  /** A writer is configured, the month has kudos and the policy lets the caller regenerate. */
  readonly canRegenerate: boolean
}

export interface GetRecapInput {
  /** Defaults to the current month (from the Clock). */
  readonly month?: RecapMonth
}

/**
 * A month's recap. Opening a month with kudos and no cached summary writes one
 * (when a writer is configured and the cooldown allows); a cached summary is
 * returned without calling the writer.
 */
export class GetRecap {
  constructor(
    private readonly identity: IdentityProvider,
    private readonly policy: RecapPolicy,
    private readonly kudos: RecapDataSource,
    private readonly recaps: RecapRepository,
    private readonly writer: RecapWriter,
    private readonly clock: Clock,
    private readonly config: AppConfig,
    private readonly audit: AuditLog,
  ) {}

  async execute(input: GetRecapInput = {}): Promise<Result<RecapView, UnauthorizedError | ValidationError | InfrastructureError>> {
    const caller = await this.identity.current()
    if (!caller.ok) return caller
    if (!this.policy.can(caller.value, 'view')) return err(new UnauthorizedError('Not allowed to see the recap'))

    const current = monthContaining(this.clock.now(), this.config.timeZone)
    const month = input.month ?? current
    if (month > current) return err(new ValidationError('That month has not started yet', 'month'))

    const kudos = await this.kudos.kudosIn(intervalOf(month, this.config.timeZone))
    if (!kudos.ok) return kudos
    const stats = computeStats(month, kudos.value, this.config.timeZone)
    const hasKudos = kudos.value.length > 0

    let summary: SummaryState
    if (!hasKudos) {
      summary = { state: 'emptyMonth' }
    } else {
      const cached = await this.recaps.find(month)
      if (!cached.ok) {
        summary = { state: 'unavailable', retryAt: null }
      } else if (cached.value) {
        const shown = currentSummary(cached.value.summary, kudos.value)
        summary = { state: 'ready', ...shown, generatedAt: cached.value.generatedAt }
      } else if (!this.writer.configured || !this.policy.can(caller.value, 'generate')) {
        summary = { state: 'notGenerated' }
      } else {
        const written = await writeSummary({ recaps: this.recaps, writer: this.writer, clock: this.clock }, month, kudos.value, stats, caller.value.id)
        await this.audit.record({ actorId: caller.value.id, action: AuditAction.GenerateRecap, targetId: month, outcome: outcomeOf(written), at: this.clock.now() })
        summary = written.ok
          ? { state: 'ready', ...written.value.summary, generatedAt: written.value.generatedAt }
          : { state: 'unavailable', retryAt: written.error._tag === 'Cooldown' ? written.error.retryAt : null }
      }
    }

    return ok({
      month,
      label: monthLabel(month),
      isCurrentMonth: month === current,
      previousMonth: previousMonthKey(month),
      nextMonth: month === current ? null : nextMonthKey(month),
      stats,
      summary,
      canRegenerate: this.writer.configured && hasKudos && this.policy.can(caller.value, 'regenerate'),
    })
  }
}
