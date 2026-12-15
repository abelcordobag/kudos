/**
 * Every expected failure is a DomainError with a `_tag`. Entry adapters switch
 * on the tag to choose an HTTP status or a UI message. Context-specific errors
 * live next to the domain they belong to and extend this base.
 */
export abstract class DomainError extends Error {
  abstract readonly _tag: string

  constructor(message: string) {
    super(message)
    this.name = new.target.name
  }
}

export class UnauthorizedError extends DomainError {
  readonly _tag = 'Unauthorized' as const
}

export class NotFoundError extends DomainError {
  readonly _tag = 'NotFound' as const
}

export class ConflictError extends DomainError {
  readonly _tag = 'Conflict' as const
}

export class ValidationError extends DomainError {
  readonly _tag = 'Validation' as const

  constructor(
    message: string,
    readonly field?: string,
  ) {
    super(message)
  }
}

/**
 * The provider itself failed (I/O error, timeout, 5xx). A provider 4xx is NOT
 * this: the adapter maps it to NotFound / Conflict / Validation.
 */
export class InfrastructureError extends DomainError {
  readonly _tag = 'Infrastructure' as const

  constructor(
    message: string,
    readonly cause?: unknown,
  ) {
    super(message)
  }
}
