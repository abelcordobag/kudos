import { createHmac, timingSafeEqual } from 'node:crypto'
import type { Clock } from '@/lib/core/shared/clock'
import { InfrastructureError, UnauthorizedError } from '@/lib/core/shared/errors'
import type { Caller, IdentityProvider } from '@/lib/core/shared/identity'
import { UserId } from '@/lib/core/shared/ids'
import { err, ok, type Result } from '@/lib/core/shared/result'
import type { SessionStore } from '@/lib/core/user/ports/SessionStore'
import type { UserRepository } from '@/lib/core/user/ports/UserRepository'
import type { CookieJar, CookieOptions } from '@/lib/infra/shared/CookieJar'

export const SESSION_COOKIE = 'kudos_session'
export const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60
export const SESSION_SECRET_MIN_LENGTH = 32

const signedOut = () => err(new UnauthorizedError('Sign in to continue'))

/**
 * Demo login: the session is a cookie `<base64url user id>.<expiry ms>.<HMAC>`,
 * signed with SESSION_SECRET. It carries only the id and its expiry (from the
 * Clock); the role is read from the database on every request, so a deleted
 * user or a changed role takes effect at once.
 *
 * Fails closed: without a secret of at least 32 characters nobody is
 * identified and no session can start. A missing, malformed, tampered or
 * expired cookie, or one for an unknown or soft-deleted user, is Unauthorized.
 *
 * Swapping in SSO means another IdentityProvider + SessionStore adapter wired
 * in makeContainer(); nothing else changes.
 */
export class DemoIdentityProvider implements IdentityProvider, SessionStore {
  private readonly secret: string | null
  private readonly secure: boolean

  constructor(
    private readonly cookies: CookieJar,
    private readonly users: UserRepository,
    private readonly clock: Clock,
    env: Readonly<Record<string, string | undefined>> = process.env,
  ) {
    const secret = env.SESSION_SECRET ?? ''
    this.secret = secret.length >= SESSION_SECRET_MIN_LENGTH ? secret : null
    this.secure = env.NODE_ENV === 'production'
  }

  async current(): Promise<Result<Caller, UnauthorizedError | InfrastructureError>> {
    if (!this.secret) return signedOut()

    let token: string | undefined
    try {
      token = await this.cookies.get(SESSION_COOKIE)
    } catch (cause) {
      return err(new InfrastructureError('Could not read the session cookie', cause))
    }
    if (!token) return signedOut()

    const rawId = this.verify(token, this.secret)
    if (rawId === null) return signedOut()
    const id = UserId(rawId)
    if (!id.ok) return signedOut()

    const user = await this.users.findById(id.value)
    if (!user.ok) {
      const error = user.error
      return error._tag === 'NotFound' ? signedOut() : err(error)
    }
    return ok({ id: user.value.id, role: user.value.role })
  }

  async start(userId: UserId): Promise<Result<void, InfrastructureError>> {
    if (!this.secret) {
      return err(new InfrastructureError(`SESSION_SECRET is missing or shorter than ${SESSION_SECRET_MIN_LENGTH} characters`))
    }
    const expiresAt = this.clock.now().getTime() + SESSION_TTL_SECONDS * 1000
    const payload = `${Buffer.from(userId, 'utf8').toString('base64url')}.${expiresAt}`
    return this.write(`${payload}.${sign(payload, this.secret)}`, SESSION_TTL_SECONDS)
  }

  async end(): Promise<Result<void, InfrastructureError>> {
    return this.write('', 0)
  }

  /** The user id of a well-formed, correctly signed, unexpired token; otherwise null. */
  private verify(token: string, secret: string): string | null {
    const parts = token.split('.')
    if (parts.length !== 3) return null
    const [encodedId, expiry, signature] = parts as [string, string, string]
    if (!/^\d{1,15}$/.test(expiry)) return null

    // Compare the text, not decoded bytes: base64url decoding accepts several
    // spellings of the same bytes, and only the one we wrote is valid.
    const expected = Buffer.from(sign(`${encodedId}.${expiry}`, secret), 'utf8')
    const given = Buffer.from(signature, 'utf8')
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null

    if (Number(expiry) <= this.clock.now().getTime()) return null
    return Buffer.from(encodedId, 'base64url').toString('utf8')
  }

  private async write(value: string, maxAge: number): Promise<Result<void, InfrastructureError>> {
    const options: CookieOptions = { httpOnly: true, sameSite: 'lax', secure: this.secure, path: '/', maxAge }
    try {
      await this.cookies.set(SESSION_COOKIE, value, options)
      return ok(undefined)
    } catch (cause) {
      return err(new InfrastructureError('Could not write the session cookie', cause))
    }
  }
}

const sign = (payload: string, secret: string) => createHmac('sha256', secret).update(payload).digest('base64url')
