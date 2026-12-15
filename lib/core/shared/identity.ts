import type { InfrastructureError, UnauthorizedError } from './errors'
import type { UserId } from './ids'
import type { Result } from './result'

/**
 * The ONLY place role literals exist. Everything else references `Role.X`.
 * Policies grant a capability by listing roles, never by negation
 * (`role !== Role.Member` would silently grant every role added later).
 */
export const Role = {
  Admin: 'admin',
  Member: 'member',
} as const
export type Role = (typeof Role)[keyof typeof Role]

export interface Caller {
  readonly id: UserId
  readonly role: Role
}

/** Who is calling. One of the two auth ports; the other is `<Context>Policy`. */
export interface IdentityProvider {
  current(): Promise<Result<Caller, UnauthorizedError | InfrastructureError>>
}

/**
 * Shape of a per-context policy. Define the real one in
 * lib/core/<context>/ports/<Context>Policy.ts with that context's actions:
 *
 *   export type RedemptionAction = 'request' | 'approve' | 'reject'
 *   export interface RedemptionPolicy {
 *     can(caller: Caller, action: RedemptionAction, subject?: RedemptionSubject): boolean
 *   }
 */
