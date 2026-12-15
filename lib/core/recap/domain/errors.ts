import { DomainError } from '../../shared/errors'

/** A summary was written for this month less than RECAP_COOLDOWN_MS ago. */
export class RecapCooldownError extends DomainError {
  readonly _tag = 'Cooldown' as const

  constructor(readonly retryAt: Date) {
    super('The summary was written a few minutes ago. Try again later.')
  }
}
