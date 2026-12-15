import { DomainError } from '../../shared/errors'

/** Nobody can give kudos to themselves. */
export class SelfKudoError extends DomainError {
  readonly _tag = 'SelfKudo' as const
}

/** The sender already gave the maximum number of kudos to this receiver today (company time zone). */
export class DailyLimitReachedError extends DomainError {
  readonly _tag = 'DailyLimitReached' as const
}
