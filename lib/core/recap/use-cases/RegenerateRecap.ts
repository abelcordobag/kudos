import { AuditAction, type AuditLog, outcomeOf } from '../../shared/audit'
import type { Clock } from '../../shared/clock'
import type { AppConfig } from '../../shared/config'
import { ConflictError, type InfrastructureError, UnauthorizedError, ValidationError } from '../../shared/errors'
import type { IdentityProvider } from '../../shared/identity'
import type { RecapMonth, UserId } from '../../shared/ids'
import { err, type Result } from '../../shared/result'
import type { RecapCooldownError } from '../domain/errors'
import { type StoredRecap, computeStats, intervalOf, monthContaining } from '../domain/recap'
import type { RecapDataSource } from '../ports/RecapDataSource'
import type { RecapPolicy } from '../ports/RecapPolicy'
import type { RecapRepository } from '../ports/RecapRepository'
import type { RecapWriter } from '../ports/RecapWriter'
import { writeSummary } from './writeSummary'

export interface RegenerateRecapInput {
  readonly month: RecapMonth
}

export type RegenerateRecapError = UnauthorizedError | ValidationError | ConflictError | RecapCooldownError | InfrastructureError

/** Replaces a month's summary with a new one. Admins only, a writer must be configured, once per cooldown. */
export class RegenerateRecap {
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

  async execute(input: RegenerateRecapInput): Promise<Result<StoredRecap, RegenerateRecapError>> {
    let actorId: UserId | null = null
    const result = await this.regenerate(input, (id) => (actorId = id))
    await this.audit.record({ actorId, action: AuditAction.RegenerateRecap, targetId: input.month, outcome: outcomeOf(result), at: this.clock.now() })
    return result
  }

  private async regenerate(input: RegenerateRecapInput, identified: (id: UserId) => void): Promise<Result<StoredRecap, RegenerateRecapError>> {
    const caller = await this.identity.current()
    if (!caller.ok) return caller
    identified(caller.value.id)
    if (!this.policy.can(caller.value, 'regenerate')) return err(new UnauthorizedError('Only an admin can regenerate the summary'))
    if (!this.writer.configured) return err(new ConflictError('No summary writer is configured'))

    const current = monthContaining(this.clock.now(), this.config.timeZone)
    if (input.month > current) return err(new ValidationError('That month has not started yet', 'month'))

    const kudos = await this.kudos.kudosIn(intervalOf(input.month, this.config.timeZone))
    if (!kudos.ok) return kudos
    if (kudos.value.length === 0) return err(new ValidationError('There are no kudos in this month to summarize', 'month'))

    return writeSummary({ recaps: this.recaps, writer: this.writer, clock: this.clock }, input.month, kudos.value, computeStats(input.month, kudos.value, this.config.timeZone), caller.value.id)
  }
}
