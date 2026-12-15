import { DomainError } from '../../shared/errors'

/** The reward costs more than the person's available points. */
export class InsufficientBalanceError extends DomainError {
  readonly _tag = 'InsufficientBalance' as const

  constructor(
    message: string,
    readonly available: number,
  ) {
    super(message)
  }
}
