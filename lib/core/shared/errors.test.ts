import { describe, expect, it } from 'vitest'
import {
  ConflictError,
  DomainError,
  InfrastructureError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from './errors'

describe('DomainError', () => {
  it.each([
    [new UnauthorizedError('no'), 'Unauthorized', 'UnauthorizedError'],
    [new NotFoundError('no'), 'NotFound', 'NotFoundError'],
    [new ConflictError('no'), 'Conflict', 'ConflictError'],
    [new ValidationError('no'), 'Validation', 'ValidationError'],
    [new InfrastructureError('no'), 'Infrastructure', 'InfrastructureError'],
  ])('%o exposes _tag %s', (error, tag, name) => {
    expect(error._tag).toBe(tag)
    expect(error.name).toBe(name)
    expect(error.message).toBe('no')
    expect(error).toBeInstanceOf(DomainError)
    expect(error).toBeInstanceOf(Error)
  })

  it('lets a context define its own tagged error', () => {
    class AllowanceExceededError extends DomainError {
      readonly _tag = 'AllowanceExceeded' as const
    }

    const error: DomainError = new AllowanceExceededError('Only 10 points left')

    expect(error._tag).toBe('AllowanceExceeded')
    expect(error.name).toBe('AllowanceExceededError')
  })

  it('keeps the offending field on a ValidationError and the cause on an InfrastructureError', () => {
    const cause = new Error('disk full')

    expect(new ValidationError('Too long', 'message').field).toBe('message')
    expect(new InfrastructureError('Could not save', cause).cause).toBe(cause)
  })

  it('maps exhaustively by _tag, as an entry adapter does', () => {
    type AnyError = UnauthorizedError | NotFoundError | ConflictError | ValidationError | InfrastructureError
    const toStatus = (error: AnyError): number => {
      switch (error._tag) {
        case 'Unauthorized':
          return 403
        case 'NotFound':
          return 404
        case 'Conflict':
          return 409
        case 'Validation':
          return 422
        case 'Infrastructure':
          return 500
      }
    }

    expect(toStatus(new ConflictError('taken'))).toBe(409)
    expect(toStatus(new ValidationError('bad'))).toBe(422)
  })
})
