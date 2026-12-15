import { UnauthorizedError } from '@/lib/core/shared/errors'
import type { IdentityProvider } from '@/lib/core/shared/identity'
import { err } from '@/lib/core/shared/result'

/**
 * Placeholder until the demo login exists: nobody is ever identified, so every
 * use-case that needs a caller returns Unauthorized (deny by default).
 *
 * The "Demo login and app shell" work order replaces this adapter in
 * makeContainer(). Never replace it with a fixed test user.
 */
export class UnauthenticatedIdentityProvider implements IdentityProvider {
  async current() {
    return err(new UnauthorizedError('Sign in to continue'))
  }
}
