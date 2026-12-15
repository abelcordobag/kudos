import { UnauthorizedError } from '../errors'
import { type Caller, type IdentityProvider, Role } from '../identity'
import { UserId } from '../ids'
import { err, ok } from '../result'

/** Brands a test id; fails the test on an empty value. */
export const testUserId = (raw: string): UserId => {
  const id = UserId(raw)
  if (!id.ok) throw new Error(`bad test id: ${raw}`)
  return id.value
}

export const member = (raw = 'u-member'): Caller => ({ id: testUserId(raw), role: Role.Member })
export const admin = (raw = 'u-admin'): Caller => ({ id: testUserId(raw), role: Role.Admin })

/** Fake IdentityProvider: the given caller, or nobody. */
export const signedInAs = (caller: Caller): IdentityProvider => ({ current: async () => ok(caller) })
export const nobodySignedIn: IdentityProvider = { current: async () => err(new UnauthorizedError('No session')) }
