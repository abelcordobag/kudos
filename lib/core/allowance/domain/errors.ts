import { DomainError } from '../../shared/errors'

/** The kudo's points are more than the sender has left to give this month. */
export class AllowanceExceededError extends DomainError {
  readonly _tag = 'AllowanceExceeded' as const

  constructor(
    message: string,
    readonly remaining: number,
  ) {
    super(message)
  }
}
